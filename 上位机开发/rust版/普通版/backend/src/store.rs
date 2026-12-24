//! 独立 SQLite 数据库。程序与全部点位作为一个版本整体保存，禁止覆盖他人已经修改的版本。
use super::LIMITS;
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{path::Path, sync::Mutex};

type Result<T> = std::result::Result<T, String>;

fn speed() -> f64 {
    5.0
}
fn program_speed() -> f64 {
    0.0
}
fn manual() -> String {
    "manual".into()
}
fn none() -> String {
    "none".into()
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Point {
    pub joints_deg: [f64; 6],
    #[serde(default = "none")]
    pub hand_action: String,
    #[serde(default)]
    pub hand_percent: f64,
    #[serde(default = "speed")]
    pub speed: f64,
    #[serde(default)]
    pub dwell_ms: u32,
    #[serde(default)]
    pub time_ms: u32,
    #[serde(default = "manual")]
    pub kind: String,
    #[serde(default)]
    pub note: String,
}
impl Point {
    pub fn validate(&self) -> Result<()> {
        for (i, (v, (low, high))) in self.joints_deg.iter().zip(LIMITS).enumerate() {
            if !(low as f64..=high as f64).contains(v) {
                return Err(format!("J{} 角度超出限位", i + 1));
            }
        }
        if !matches!(
            self.hand_action.as_str(),
            "none" | "open" | "close" | "percent"
        ) || !(0.0..=100.0).contains(&self.hand_percent)
        {
            return Err("请核对手爪动作和开度".into());
        }
        if !(0.01..=100.0).contains(&self.speed)
            || self.dwell_ms > 3600000
            || !matches!(self.kind.as_str(), "manual" | "edit")
            || self.note.chars().count() > 1000
        {
            return Err("请核对点位速度、类型、停留时间与备注".into());
        }
        Ok(())
    }
}

#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Program {
    name: String,
    #[serde(default)]
    note: String,
    #[serde(default = "program_speed")]
    program_speed: f64,
    #[serde(default)]
    points: Vec<Point>,
    #[serde(default, skip_serializing)]
    expected_revision: Option<i64>,
}

pub struct Store(Mutex<Connection>);
fn sql(e: rusqlite::Error) -> String {
    if e.sqlite_error_code() == Some(rusqlite::ErrorCode::ConstraintViolation) {
        "名称已存在或记录冲突".into()
    } else {
        format!("本地数据读写失败：{e}")
    }
}
fn parse(s: String) -> Result<Value> {
    serde_json::from_str(&s).map_err(|_| "本地记录格式无效".into())
}

impl Store {
    pub fn open(path: &Path) -> Result<Self> {
        let conn = Connection::open(path).map_err(sql)?;
        conn.execute_batch("PRAGMA journal_mode=WAL;
           CREATE TABLE IF NOT EXISTS programs(
             id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE NOT NULL, data TEXT NOT NULL,
             revision INTEGER NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
           CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY, data TEXT NOT NULL);
           CREATE TABLE IF NOT EXISTS tasks(id TEXT PRIMARY KEY, data TEXT NOT NULL);
           CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY, task TEXT NOT NULL, data TEXT NOT NULL);
           CREATE INDEX IF NOT EXISTS events_by_task ON events(task);").map_err(sql)?;
        let db = Self(Mutex::new(conn));
        let interrupted = {
            let db = db.0.lock().unwrap();
            let mut q=db.prepare("SELECT id FROM tasks WHERE json_extract(data,'$.state') IN ('accepted','running','dwelling','paused')").map_err(sql)?;
            let rows = q
                .query_map([], |r| r.get::<_, String>(0))
                .map_err(sql)?
                .collect::<rusqlite::Result<Vec<_>>>()
                .map_err(sql)?;
            rows
        };
        for id in interrupted {
            db.event(
                &id,
                json!({"state":"interrupted","message":"上位机重启，执行结果待核对"}),
            )?;
        }
        Ok(db)
    }

    fn read_program(conn: &Connection, id: i64) -> Result<Value> {
        let row = conn
            .query_row(
                "SELECT json_set(data,'$.id',id,'$.revision',revision,
                    '$.created_at',created_at,'$.updated_at',updated_at) FROM programs WHERE id=?",
                [id],
                |row| row.get(0),
            )
            .optional()
            .map_err(sql)?
            .ok_or("程序不存在")?;
        parse(row)
    }

    pub fn program(&self, id: i64) -> Result<Value> {
        Self::read_program(&self.0.lock().unwrap(), id)
    }
    pub fn programs(&self) -> Result<Value> {
        let db = self.0.lock().unwrap();
        let mut q = db
            .prepare(
                "SELECT json_set(json_remove(data,'$.points'),'$.point_count',
                json_array_length(data,'$.points'),'$.id',id,'$.revision',revision,
                '$.created_at',created_at,'$.updated_at',updated_at) FROM programs ORDER BY id",
            )
            .map_err(sql)?;
        let rows = q.query_map([], |r| r.get(0)).map_err(sql)?;
        rows.map(|r| parse(r.map_err(sql)?))
            .collect::<Result<Vec<_>>>()
            .map(Value::Array)
    }
    pub fn save(&self, id: Option<i64>, mut p: Program) -> Result<Value> {
        p.name = p.name.trim().to_owned();
        if p.name.is_empty()
            || p.name.chars().count() > 100
            || p.note.chars().count() > 2000
            || p.points.len() > 1000
            || !(0.0..=100.0).contains(&p.program_speed)
        {
            return Err("程序名称、备注、点位数量或程序速度超出限制".into());
        }
        for point in &p.points {
            point.validate()?
        }
        let data = json!(&p).to_string();
        let now = Utc::now().to_rfc3339();
        let mut db = self.0.lock().unwrap();
        let tx = db.transaction().map_err(sql)?;
        let id = if let Some(id) = id {
            if tx.execute("UPDATE programs SET name=?,data=?,updated_at=?,revision=revision+1 WHERE id=? AND revision=?",
                           params![p.name,data,now,id,p.expected_revision]).map_err(sql)?==0 {
                return Err("程序已被修改，请重新读取后保存".into())
            }
            id
        } else {
            tx.execute(
                "INSERT INTO programs(name,data,created_at,updated_at,revision) VALUES(?,?,?,?,1)",
                params![p.name, data, now, now],
            )
            .map_err(sql)?;
            tx.last_insert_rowid()
        };
        let saved = Self::read_program(&tx, id)?;
        tx.commit().map_err(sql)?;
        Ok(saved)
    }
    pub fn remove(&self, id: i64) -> Result<Value> {
        if self
            .0
            .lock()
            .unwrap()
            .execute("DELETE FROM programs WHERE id=?", [id])
            .map_err(sql)?
            == 0
        {
            return Err("程序不存在".into());
        }
        Ok(json!({"deleted":true,"id":id}))
    }

    pub fn settings(&self, changes: Option<Value>) -> Result<Value> {
        let db = self.0.lock().unwrap();
        let mut s = match db
            .query_row("SELECT data FROM settings WHERE id=1", [], |r| r.get(0))
            .optional()
            .map_err(sql)?
        {
            Some(data) => parse(data)?,
            None => {
                json!({"record_interval_ms":200,"still_threshold_deg":0.5,"edit_speed_limit":100.0})
            }
        };
        if let Some(changes) = changes {
            for (k, v) in changes.as_object().ok_or("设置格式错误")? {
                let ok = match k.as_str() {
                    "record_interval_ms" => v.as_u64().is_some_and(|n| (50..=10000).contains(&n)),
                    "still_threshold_deg" => v.as_f64().is_some_and(|n| (0.01..=10.).contains(&n)),
                    "edit_speed_limit" => v.as_f64().is_some_and(|n| (0.1..=100.).contains(&n)),
                    _ => false,
                };
                if !ok {
                    return Err(format!("设置项 {k} 或数值无效"));
                }
                s[k] = v.clone();
            }
            db.execute(
                "INSERT OR REPLACE INTO settings VALUES(1,?)",
                [s.to_string()],
            )
            .map_err(sql)?;
        }
        Ok(s)
    }
    pub fn start(&self, snapshot: Value) -> Result<String> {
        let mut db = self.0.lock().unwrap();
        let tx = db.transaction().map_err(sql)?;
        let id: String = tx
            .query_row("SELECT lower(hex(randomblob(16)))", [], |r| r.get(0))
            .map_err(sql)?;
        let now = Utc::now().to_rfc3339();
        let event = json!({"created_at":now,"state":"accepted","message":"任务已保存，等待执行"});
        let doc = json!({"id":id,"snapshot":snapshot,"runtime":"serial","created_at":now,"updated_at":now,
                       "progress":event,"state":"accepted"});
        tx.execute(
            "INSERT INTO tasks VALUES(?,?)",
            params![id, doc.to_string()],
        )
        .map_err(sql)?;
        tx.execute(
            "INSERT INTO events(task,data) VALUES(?,?)",
            params![id, event.to_string()],
        )
        .map_err(sql)?;
        tx.commit().map_err(sql)?;
        Ok(id)
    }
    pub fn event(&self, id: &str, mut e: Value) -> Result<()> {
        let mut db = self.0.lock().unwrap();
        let tx = db.transaction().map_err(sql)?;
        let now = Utc::now().to_rfc3339();
        e["created_at"] = json!(now);
        let data = e.to_string();
        let changed=tx.execute("UPDATE tasks SET data=json_set(data,'$.progress',json(?),'$.state',?,
                   '$.updated_at',?) WHERE id=? AND json_extract(data,'$.state') IN ('accepted','running','dwelling','paused')",
                params![data,e["state"].as_str().ok_or("任务状态无效")?,now,id]).map_err(sql)?;
        if changed != 0 {
            tx.execute(
                "INSERT INTO events(task,data) VALUES(?,?)",
                params![id, data],
            )
            .map_err(sql)?;
        }
        tx.commit().map_err(sql)
    }
    pub fn task(&self, id: &str, history: bool) -> Result<Value> {
        let db = self.0.lock().unwrap();
        let mut doc = parse(
            db.query_row("SELECT data FROM tasks WHERE id=?", [id], |r| r.get(0))
                .optional()
                .map_err(sql)?
                .ok_or("任务不存在")?,
        )?;
        if history {
            let mut q = db
                .prepare("SELECT json_set(data,'$.id',id) FROM events WHERE task=? ORDER BY id")
                .map_err(sql)?;
            let rows = q.query_map([id], |r| r.get(0)).map_err(sql)?;
            doc["events"] = Value::Array(
                rows.map(|r| parse(r.map_err(sql)?))
                    .collect::<Result<Vec<_>>>()?,
            );
        }
        Ok(doc)
    }
    pub fn tasks(&self) -> Result<Value> {
        let db = self.0.lock().unwrap();
        let mut q = db
            .prepare(
                "SELECT json_remove(data,'$.snapshot') FROM tasks ORDER BY rowid DESC LIMIT 100",
            )
            .map_err(sql)?;
        let rows = q.query_map([], |r| r.get(0)).map_err(sql)?;
        rows.map(|r| parse(r.map_err(sql)?))
            .collect::<Result<Vec<_>>>()
            .map(Value::Array)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn revisions_and_independent_speeds() {
        let db = Store::open(Path::new(":memory:")).unwrap();
        let mut body = json!({"name":"示教一","points":[{"joints_deg":[0,0,90,0,0,0],"speed":12}],"program_speed":3});
        let p = db
            .save(None, serde_json::from_value(body.clone()).unwrap())
            .unwrap();
        let id = p["id"].as_i64().unwrap();
        body["expected_revision"] = json!(1);
        body["program_speed"] = json!(5);
        let saved = db
            .save(Some(id), serde_json::from_value(body.clone()).unwrap())
            .unwrap();
        assert_eq!(saved["points"][0]["speed"], 12.0);
        assert_eq!(saved["program_speed"], 5.0);
        assert!(db
            .save(Some(id), serde_json::from_value(body).unwrap())
            .is_err());
        assert_eq!(db.programs().unwrap()[0]["point_count"], 1);
        db.remove(id).unwrap();
        assert_eq!(db.programs().unwrap(), json!([]));
    }
    #[test]
    fn final_state_cannot_be_overwritten() {
        let db = Store::open(Path::new(":memory:")).unwrap();
        let id = db.start(json!({})).unwrap();
        db.event(&id, json!({"state":"stopped"})).unwrap();
        db.event(&id, json!({"state":"succeeded"})).unwrap();
        assert_eq!(
            db.task(&id, true).unwrap()["events"]
                .as_array()
                .unwrap()
                .len(),
            2
        );
        assert_eq!(db.tasks().unwrap()[0]["state"], "stopped");
    }
}
