use crate::{invalid, model, unavailable, Result};
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Value};
use std::{
    path::Path,
    sync::{Mutex, MutexGuard},
};

pub struct Store(Mutex<Connection>);

fn now() -> String {
    Utc::now().to_rfc3339()
}
fn decode(s: String) -> Result<Value> {
    serde_json::from_str(&s).map_err(|_| unavailable("本地记录损坏，无法读取"))
}

pub fn terminal(state: &Value) -> bool {
    matches!(
        state.as_str(),
        Some("succeeded" | "failed" | "interrupted" | "stopped" | "canceled")
    )
}

impl Store {
    pub fn open(path: &Path) -> Result<Self> {
        let db = Connection::open(path)?;
        db.execute_batch("
            PRAGMA journal_mode=WAL;
            PRAGMA foreign_keys=ON;
            CREATE TABLE IF NOT EXISTS programs(
                id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE NOT NULL, revision INTEGER NOT NULL,
                body TEXT NOT NULL, created TEXT NOT NULL, updated TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY, body TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS tasks(
                id TEXT PRIMARY KEY,snapshot TEXT NOT NULL,progress TEXT NOT NULL,
                created TEXT NOT NULL,updated TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS events(
                id INTEGER PRIMARY KEY,task_id TEXT NOT NULL REFERENCES tasks(id),
                created TEXT NOT NULL,event TEXT NOT NULL);
            CREATE INDEX IF NOT EXISTS by_task ON events(task_id,id);
        ")?;
        let store = Self(Mutex::new(db));
        // 不重放重启前的动作，只把未收到终态的记录标为待核对。
        let pending = {
            let db = store.db()?;
            let mut stmt = db.prepare("SELECT id,progress FROM tasks")?;
            let mut ids = vec![];
            let mut rows = stmt.query([])?;
            while let Some(row) = rows.next()? {
                if !terminal(&decode(row.get(1)?)?["state"]) {
                    ids.push(row.get::<_, String>(0)?);
                }
            }
            ids
        };
        for id in pending {
            store.event(
                &id,
                &json!({"state":"interrupted","message":"上位机重启，任务结果待核对"}),
            )?;
        }
        Ok(store)
    }
    fn db(&self) -> Result<MutexGuard<'_, Connection>> {
        self.0.lock().map_err(|_| unavailable("本地数据不可用"))
    }

    pub fn save(&self, id: Option<i64>, mut body: model::Program) -> Result<Value> {
        body.check()?;
        let db = self.db()?;
        let ts = now();
        let text = json!(body).to_string();
        let id = if let Some(id) = id {
            let n = db.execute(
                "UPDATE programs SET name=?1,body=?2,updated=?3,revision=revision+1
                WHERE id=?4 AND revision=?5",
                params![body.name, text, ts, id, body.expected_revision],
            )?;
            if n != 1 {
                return Err(invalid("程序不存在或已被修改，请重新读取后保存"));
            }
            id
        } else {
            db.execute(
                "INSERT INTO programs(name,body,revision,created,updated) VALUES(?1,?2,1,?3,?3)",
                params![body.name, text, ts],
            )?;
            db.last_insert_rowid()
        };
        Self::read_program(&db, id)
    }

    fn read_program(db: &Connection, id: i64) -> Result<Value> {
        let (text, revision, created, updated): (String, i64, String, String) = db.query_row(
            "SELECT body,revision,created,updated FROM programs WHERE id=?1",
            [id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
        )?;
        let mut body = decode(text)?;
        body["id"] = json!(id);
        body["revision"] = json!(revision);
        body["created_at"] = json!(created);
        body["updated_at"] = json!(updated);
        Ok(body)
    }

    pub fn program(&self, id: i64) -> Result<Value> {
        let db = self.db()?;
        Self::read_program(&db, id)
    }

    pub fn list(&self) -> Result<Value> {
        let db = self.db()?;
        let mut stmt=db.prepare("SELECT id,name,revision,created,updated,json_extract(body,'$.note'),
            json_extract(body,'$.program_speed'),json_array_length(body,'$.points') FROM programs ORDER BY id")?;
        let mut rows = stmt.query([])?;
        let mut result = vec![];
        while let Some(row) = rows.next()? {
            result.push(json!({
                "id":row.get::<_,i64>(0)?,"name":row.get::<_,String>(1)?,"revision":row.get::<_,i64>(2)?,
                "created_at":row.get::<_,String>(3)?,"updated_at":row.get::<_,String>(4)?,
                "note":row.get::<_,String>(5)?,"program_speed":row.get::<_,f64>(6)?,"point_count":row.get::<_,i64>(7)?
            }));
        }
        Ok(Value::Array(result))
    }

    pub fn remove(&self, id: i64) -> Result<Value> {
        let db = self.db()?;
        if db.execute("DELETE FROM programs WHERE id=?1", [id])? == 0 {
            return Err(rusqlite::Error::QueryReturnedNoRows.into());
        }
        Ok(json!({"id":id,"deleted":true}))
    }

    pub fn settings(&self, changes: Option<Value>) -> Result<Value> {
        let db = self.db()?;
        let mut settings = db
            .query_row("SELECT body FROM settings WHERE id=1", [], |row| row.get(0))
            .optional()?
            .map(decode)
            .transpose()?
            .unwrap_or_else(|| {
                json!({
                    "record_interval_ms":200,"still_threshold_deg":0.5,"edit_speed_limit":100.
                })
            });
        if let Some(changes) = changes {
            model::settings(&changes)?;
            for (k, v) in changes.as_object().unwrap() {
                settings[k] = v.clone();
            }
            db.execute(
                "INSERT OR REPLACE INTO settings(id,body) VALUES(1,?1)",
                [settings.to_string()],
            )?;
        }
        Ok(settings)
    }

    pub fn create_task(&self, id: &str, snapshot: &Value) -> Result<()> {
        let mut db = self.db()?;
        let tx = db.transaction()?;
        let event = json!({"state":"accepted","message":"任务已保存，等待 ROS 2 接收"}).to_string();
        let ts = now();
        tx.execute(
            "INSERT INTO tasks VALUES(?1,?2,?3,?4,?4)",
            params![id, snapshot.to_string(), event, ts],
        )?;
        tx.execute(
            "INSERT INTO events(task_id,created,event) VALUES(?1,?2,?3)",
            params![id, ts, event],
        )?;
        tx.commit()?;
        Ok(())
    }

    pub fn event(&self, id: &str, event: &Value) -> Result<()> {
        let mut db = self.db()?;
        let tx = db.transaction()?;
        let prev = decode(tx.query_row(
            "SELECT progress FROM tasks WHERE id=?1",
            [id],
            |row| row.get(0),
        )?)?;
        if terminal(&prev["state"]) {
            return Ok(());
        }
        let ts = now();
        let body = event.to_string();
        tx.execute(
            "UPDATE tasks SET progress=?1,updated=?2 WHERE id=?3",
            params![body, ts, id],
        )?;
        tx.execute(
            "INSERT INTO events(task_id,created,event) VALUES(?1,?2,?3)",
            params![id, ts, body],
        )?;
        tx.commit()?;
        Ok(())
    }

    fn summary(row: &rusqlite::Row<'_>) -> Result<Value> {
        let progress = decode(row.get(1)?)?;
        Ok(json!({"id":row.get::<_,String>(0)?,"runtime":"ros2_rust",
               "state":progress["state"],"progress":progress,
               "created_at":row.get::<_,String>(2)?,"updated_at":row.get::<_,String>(3)?}))
    }

    pub fn tasks(&self) -> Result<Value> {
        let db = self.db()?;
        let mut stmt = db.prepare(
            "SELECT id,progress,created,updated FROM tasks ORDER BY created DESC LIMIT 100",
        )?;
        let mut rows = stmt.query([])?;
        let mut result = vec![];
        while let Some(row) = rows.next()? {
            result.push(Self::summary(row)?);
        }
        Ok(Value::Array(result))
    }

    pub fn task(&self, id: &str, detail: bool) -> Result<Value> {
        let db = self.db()?;
        let mut stmt = db.prepare("SELECT id,progress,created,updated FROM tasks WHERE id=?1")?;
        let mut rows = stmt.query([id])?;
        let mut task = Self::summary(rows.next()?.ok_or(rusqlite::Error::QueryReturnedNoRows)?)?;
        if detail {
            task["snapshot"] = decode(db.query_row(
                "SELECT snapshot FROM tasks WHERE id=?1",
                [id],
                |row| row.get(0),
            )?)?;
            let mut stmt =
                db.prepare("SELECT id,created,event FROM events WHERE task_id=?1 ORDER BY id")?;
            let mut rows = stmt.query([id])?;
            let mut events = vec![];
            while let Some(row) = rows.next()? {
                let mut event = decode(row.get(2)?)?;
                event["id"] = json!(row.get::<_, i64>(0)?);
                event["created_at"] = json!(row.get::<_, String>(1)?);
                events.push(event);
            }
            task["events"] = Value::Array(events);
        }
        Ok(task)
    }
}
