"""SQLite 持久化：每次操作独立连接，程序保存使用单个事务。"""

from contextlib import contextmanager
from datetime import datetime, timezone
import json
from pathlib import Path
import sqlite3
import uuid

from robot_core.models import Point, finite_number, integer


TERMINAL_STATES = ("succeeded", "failed", "stopped", "canceled", "interrupted")
DEFAULT_SETTINGS = {
    "record_interval_ms": 200,
    "still_threshold_deg": 0.5,
    "edit_speed_limit": 100.0,
}


def now():
    return datetime.now(timezone.utc).isoformat()


def encode(value):
    return json.dumps(value, ensure_ascii=False, allow_nan=False)


class Store:
    def __init__(self, path):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.connection() as db:
            db.execute("PRAGMA journal_mode=WAL")
            db.executescript("""
                CREATE TABLE IF NOT EXISTS programs (
                    id INTEGER PRIMARY KEY,
                    name TEXT NOT NULL UNIQUE,
                    note TEXT NOT NULL,
                    program_speed REAL NOT NULL DEFAULT 0.0,
                    revision INTEGER NOT NULL DEFAULT 1,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS points (
                    program_id INTEGER NOT NULL REFERENCES programs(id),
                    seq INTEGER NOT NULL,
                    payload TEXT NOT NULL,
                    PRIMARY KEY (program_id, seq)
                );
                CREATE TABLE IF NOT EXISTS settings (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS tasks (
                    id TEXT PRIMARY KEY,
                    snapshot TEXT NOT NULL,
                    state TEXT NOT NULL,
                    runtime TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    progress TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS task_events (
                    id INTEGER PRIMARY KEY,
                    task_id TEXT NOT NULL REFERENCES tasks(id),
                    created_at TEXT NOT NULL,
                    payload TEXT NOT NULL
                );
            """)
            columns = {row[1] for row in db.execute("PRAGMA table_info(programs)")}
            if "program_speed" not in columns:
                db.execute("ALTER TABLE programs ADD COLUMN program_speed REAL NOT NULL DEFAULT 0.0")

    @contextmanager
    def connection(self):
        db = sqlite3.connect(self.path, timeout=5)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys=ON")
        try:
            with db:
                yield db
        finally:
            db.close()

    def recover(self):
        """仅由单实例网关启动时调用，不重放未完成的任务。"""
        with self.connection() as db:
            tasks = db.execute("SELECT id, state FROM tasks").fetchall()
            for task in tasks:
                if task["state"] not in TERMINAL_STATES:
                    event = {"state": "interrupted", "message": "网关重启，执行结果待核对"}
                    db.execute(
                        "UPDATE tasks SET state=?, updated_at=?, progress=? WHERE id=?",
                        ("interrupted", now(), encode(event), task["id"]),
                    )
                    db.execute(
                        "INSERT INTO task_events(task_id, created_at, payload) VALUES (?, ?, ?)",
                        (task["id"], now(), encode(event)),
                    )

    def save_program(self, name, note, points, program_id=None, expected_revision=None, program_speed=0.0):
        name = name.strip()
        if not name or len(name) > 100:
            raise ValueError("程序名称必须为 1～100 字")
        if len(note) > 2000 or len(points) > 1000:
            raise ValueError("程序备注或点位数量超出限制")
        program_speed = finite_number(program_speed, "程序速度", 0.0, 100.0)
        validated = [Point(**point).to_dict() for point in points]
        timestamp = now()
        try:
            with self.connection() as db:
                if program_id is None:
                    cursor = db.execute(
                        "INSERT INTO programs(name,note,program_speed,created_at,updated_at) VALUES (?,?,?,?,?)",
                        (name, note, program_speed, timestamp, timestamp),
                    )
                    program_id = cursor.lastrowid
                else:
                    cursor = db.execute(
                        "UPDATE programs SET name=?,note=?,program_speed=?,updated_at=?,revision=revision+1 "
                        "WHERE id=? AND revision=?",
                        (name, note, program_speed, timestamp, program_id, expected_revision),
                    )
                    if not cursor.rowcount:
                        raise ValueError("程序不存在或已被修改，请重新读取后保存")
                    db.execute("DELETE FROM points WHERE program_id=?", (program_id,))
                db.executemany(
                    "INSERT INTO points(program_id,seq,payload) VALUES (?,?,?)",
                    [(program_id, index, encode(point)) for index, point in enumerate(validated)],
                )
        except sqlite3.IntegrityError as exc:
            raise ValueError("程序名称已存在") from exc
        return self.get_program(program_id)

    def get_program(self, program_id):
        with self.connection() as db:
            # 显式读事务保证元数据和点位来自同一个数据库快照。
            db.execute("BEGIN")
            row = db.execute("SELECT * FROM programs WHERE id=?", (program_id,)).fetchone()
            if row is None:
                raise KeyError("程序不存在")
            result = dict(row)
            result["points"] = [json.loads(item[0]) for item in db.execute(
                "SELECT payload FROM points WHERE program_id=? ORDER BY seq", (program_id,)
            )]
            return result

    def list_programs(self):
        with self.connection() as db:
            return [dict(row) for row in db.execute(
                "SELECT programs.*, COUNT(points.seq) AS point_count "
                "FROM programs LEFT JOIN points ON points.program_id=programs.id "
                "GROUP BY programs.id ORDER BY programs.id"
            )]

    def delete_program(self, program_id):
        with self.connection() as db:
            row = db.execute("SELECT id FROM programs WHERE id=?", (program_id,)).fetchone()
            if row is None:
                raise KeyError("程序不存在")
            db.execute("DELETE FROM points WHERE program_id=?", (program_id,))
            db.execute("DELETE FROM programs WHERE id=?", (program_id,))
        return {"id": program_id, "deleted": True}

    def get_settings(self):
        with self.connection() as db:
            return DEFAULT_SETTINGS | {row[0]: json.loads(row[1]) for row in db.execute(
                "SELECT key,value FROM settings"
            )}

    def save_settings(self, values):
        if set(values) - set(DEFAULT_SETTINGS):
            raise ValueError("包含未知设置项")
        for key, value in values.items():
            if key == "record_interval_ms":
                integer(value, "采样间隔", 50, 10000)
            elif key == "still_threshold_deg":
                finite_number(value, "静止阈值", 0.01, 10)
            else:
                finite_number(value, "编辑限速", 0.1, 100)
        with self.connection() as db:
            db.executemany(
                "INSERT INTO settings(key,value) VALUES (?,?) "
                "ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                [(key, encode(value)) for key, value in values.items()],
            )
        return self.get_settings()

    def create_task(self, snapshot, runtime):
        task_id = uuid.uuid4().hex
        event = {"state": "accepted", "message": "任务已保存，等待执行"}
        with self.connection() as db:
            db.execute("INSERT INTO tasks VALUES (?,?,?,?,?,?,?)", (
                task_id, encode(snapshot), "accepted", runtime, now(), now(), encode(event),
            ))
            db.execute(
                "INSERT INTO task_events(task_id,created_at,payload) VALUES (?,?,?)",
                (task_id, now(), encode(event)),
            )
        return task_id

    def event(self, task_id, payload):
        with self.connection() as db:
            db.execute("BEGIN IMMEDIATE")
            row = db.execute("SELECT state FROM tasks WHERE id=?", (task_id,)).fetchone()
            if row is None:
                raise KeyError("任务不存在")
            if row[0] in TERMINAL_STATES:
                return
            db.execute("UPDATE tasks SET state=?,updated_at=?,progress=? WHERE id=?", (
                payload.get("state", row[0]), now(), encode(payload), task_id,
            ))
            db.execute(
                "INSERT INTO task_events(task_id,created_at,payload) VALUES (?,?,?)",
                (task_id, now(), encode(payload)),
            )

    def get_task(self, task_id):
        with self.connection() as db:
            db.execute("BEGIN")
            row = db.execute("SELECT * FROM tasks WHERE id=?", (task_id,)).fetchone()
            if row is None:
                raise KeyError("任务不存在")
            result = dict(row)
            result["snapshot"] = json.loads(result["snapshot"])
            result["progress"] = json.loads(result["progress"])
            result["events"] = [
                {"id": item[0], "created_at": item[1], **json.loads(item[2])}
                for item in db.execute(
                    "SELECT id,created_at,payload FROM task_events WHERE task_id=? ORDER BY id",
                    (task_id,),
                )
            ]
            return result

    def list_tasks(self):
        with self.connection() as db:
            return [
                {**dict(row), "progress": json.loads(row["progress"])}
                for row in db.execute(
                    "SELECT id,state,runtime,created_at,updated_at,progress FROM tasks ORDER BY created_at DESC LIMIT 100"
                )
            ]
