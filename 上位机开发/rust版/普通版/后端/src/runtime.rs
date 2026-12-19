//! 普通版单任务调度：一次只允许一条运动，停止与暂停单独下发。
use crate::{
    device::{task_ready, Session},
    offline, protocol,
    store::{Point, Program, Store},
};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{
    path::PathBuf,
    sync::{Arc, Mutex},
    thread,
    time::{Duration, Instant},
};
type Result<T> = std::result::Result<T, String>;

#[derive(Default)]
struct Control {
    paused: bool,
    terminal: Option<&'static str>,
}
struct Task {
    id: String,
    control: Mutex<Control>,
}
impl Task {
    fn check(&self) -> Result<()> {
        if self.control.lock().unwrap().terminal.is_some() {
            return Err("任务被中止，请核对现场".into());
        }
        Ok(())
    }
    fn wait(&self, ms: u32) -> Result<()> {
        let mut remaining = Duration::from_millis(ms.into());
        loop {
            self.check()?;
            if self.control.lock().unwrap().paused {
                thread::sleep(Duration::from_millis(20));
                continue;
            }
            if remaining.is_zero() {
                return Ok(());
            }
            let start = Instant::now();
            thread::sleep(remaining.min(Duration::from_millis(20)));
            remaining = remaining.saturating_sub(start.elapsed());
        }
    }
}

fn one() -> u32 {
    1
}
fn scale() -> f64 {
    1.0
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Options {
    #[serde(default = "one")]
    loops: u32,
    #[serde(default)]
    start_index: usize,
    #[serde(default = "scale")]
    speed_scale: f64,
    program_speed: Option<f64>,
}

pub struct Runtime {
    pub db: Store,
    folder: PathBuf,
    session: Mutex<Option<Arc<Session>>>,
    task: Mutex<Option<Arc<Task>>>,
    operation: Mutex<()>,
}
impl Runtime {
    pub fn new(folder: PathBuf) -> Result<Arc<Self>> {
        std::fs::create_dir_all(&folder).map_err(|e| format!("无法建立数据目录：{e}"))?;
        Ok(Arc::new(Self {
            db: Store::open(&folder.join("t3-serial.db"))?,
            folder,
            session: Mutex::new(None),
            task: Mutex::new(None),
            operation: Mutex::new(()),
        }))
    }
    fn connected(&self) -> Result<Arc<Session>> {
        self.session
            .lock()
            .unwrap()
            .clone()
            .filter(|s| s.live())
            .ok_or("请先连接机械臂".into())
    }
    pub fn status(&self) -> Value {
        let mut s = self
            .session
            .lock()
            .unwrap()
            .as_ref()
            .map_or_else(offline, |s| s.status());
        if let Some(t) = self.task.lock().unwrap().as_ref() {
            s["active_task_id"] = json!(t.id)
        }
        s
    }
    pub fn logs(&self, after: u64) -> Value {
        self.session
            .lock()
            .unwrap()
            .as_ref()
            .map_or_else(|| json!({"entries":[],"cursor":0}), |s| s.logs(after))
    }
    fn exclusive(&self) -> Result<std::sync::MutexGuard<'_, ()>> {
        let guard = self
            .operation
            .try_lock()
            .map_err(|_| "已有设备操作正在执行")?;
        if self.task.lock().unwrap().is_some() {
            return Err("请先完成或结束当前任务".into());
        }
        Ok(guard)
    }
    pub fn connect(&self, p: Value) -> Result<Value> {
        let _guard = self.exclusive()?;
        if self.connected().is_ok() {
            return Err("请先断开当前串口".into());
        }
        let s = Session::connect(&p, &self.folder)?;
        let status = s.status();
        *self.session.lock().unwrap() = Some(s);
        Ok(json!({"status":status}))
    }
    pub fn disconnect(&self) -> Result<Value> {
        let _guard = self.exclusive()?;
        let s = self.status();
        if s["connected"] == true
            && (s["active"] == true || s["teaching"] == true || s["queue"] != 0)
        {
            return Err("请先退出示教并结束任务，再断开串口".into());
        }
        if let Some(session) = self.session.lock().unwrap().take() {
            session.close();
        }
        Ok(json!({"status":offline()}))
    }
    pub fn command(&self, p: Value) -> Result<Value> {
        let cmd = protocol::validate(p["command"].as_str().ok_or("请填写命令")?)?;
        if protocol::query(&cmd) {
            return self.connected()?.command(&cmd);
        }
        if p["confirmed"] != true {
            return Err("请先确认现场状态".into());
        }
        if protocol::urgent(&cmd) {
            let task = self.task.lock().unwrap().clone();
            // 任务可能恰好结束；不能把紧急请求交给可能已不存在的任务。
            if cmd == "!STOP" {
                if let Some(t) = task {
                    let mut ctrl = t.control.lock().unwrap();
                    ctrl.terminal.get_or_insert("stopped");
                }
                return self.connected()?.interrupt(&cmd);
            }
            if let Some(t) = task {
                return self.control(&t.id, if cmd == "!PAUSE" { "pause" } else { "resume" });
            }
            return self.connected()?.interrupt(&cmd);
        }
        let _guard = self.exclusive()?;
        self.connected()?.command(&cmd)
    }
    pub fn teach(&self, op: &str, p: Value) -> Result<Value> {
        let _guard = self.exclusive()?;
        let session = self.connected()?;
        match op {
            "mode" => session.teach(&p),
            "prepare" => session.prepare(),
            "point" | "origin" => session.capture(op == "origin"),
            _ => Err("示教请求无效".into()),
        }
    }
    pub fn remove(&self, id: i64) -> Result<Value> {
        let _guard = self.exclusive()?;
        let status = self.status();
        if status["active"] == true || status["queue"].as_u64().unwrap_or(0) != 0 {
            return Err("设备忙碌，暂时不能删除程序".into());
        }
        self.db.remove(id)
    }
    pub fn record(&self, id: i64, include_hand: bool) -> Result<Value> {
        let _guard = self.exclusive()?;
        let point = self.connected()?.capture(false)?;
        if point["teach_mode"] != "DRAG" {
            return Err("编辑示教请手动添加点位".into());
        }
        let p = self.db.program(id)?;
        let mut points = p["points"].clone();
        points.as_array_mut().ok_or("点位列表损坏")?.push(json!({
            "joints_deg":point["joints_deg"],"kind":"manual","hand_action":if include_hand{"percent"}else{"none"},
            "hand_percent":if include_hand{point["hand_percent"].clone()}else{json!(0)}
        }));
        let body = json!({"name":p["name"],"note":p["note"],"expected_revision":p["revision"],
            "points":points,"program_speed":p["program_speed"]});
        self.db.save(
            Some(id),
            serde_json::from_value::<Program>(body).map_err(|_| "示教数据无效")?,
        )
    }
    pub fn control(&self, id: &str, action: &str) -> Result<Value> {
        let task = self
            .task
            .lock()
            .unwrap()
            .clone()
            .filter(|t| t.id == id)
            .ok_or("任务不在运行中")?;
        let session = self.connected()?;
        {
            let mut ctrl = task.control.lock().unwrap();
            if ctrl.terminal.is_some() {
                return Err("任务已终止".into());
            }
            match action {
                "stop" => ctrl.terminal = Some("stopped"),
                "cancel" => ctrl.terminal = Some("canceled"),
                "pause" => ctrl.paused = true,
                "resume" if ctrl.paused => (),
                _ => return Err("任务控制指令或状态无效".into()),
            }
        }
        let status = session.status();
        let active = status["operation"]["state"] == "waiting" || status["active"] == true;
        match action {
            "stop" | "cancel" => {
                session.interrupt("!STOP")?;
            }
            "pause" if active => {
                session.interrupt("!PAUSE")?;
            }
            "resume" => {
                if active || status["state"] == "PAUSED" || status["state"] == "PAUSE_PENDING" {
                    session.interrupt("!RESUME")?;
                }
                task.control.lock().unwrap().paused = false;
            }
            _ => (),
        }
        if matches!(action, "pause" | "resume") {
            let mut event = self.db.task(id, false)?["progress"].clone();
            event["state"] = json!(if action == "pause" {
                "paused"
            } else {
                "running"
            });
            event["message"] = json!(if action == "pause" {
                "暂停请求已发送"
            } else {
                "继续执行"
            });
            self.db.event(id, event)?;
        }
        Ok(json!({"accepted":true}))
    }

    pub fn submit(self: &Arc<Self>, id: Option<i64>, body: Value) -> Result<Value> {
        let _guard = self.exclusive()?;
        let (program, mut args) = if let Some(id) = id {
            (self.db.program(id)?, body)
        } else {
            let mut p: Point = serde_json::from_value(body).map_err(|_| "点位格式错误")?;
            p.validate()?;
            p.speed = p.speed.min(
                self.db.settings(None)?["edit_speed_limit"]
                    .as_f64()
                    .ok_or("编辑限速错误")?,
            );
            (
                json!({"name":"单点运动","points":[p]}),
                json!({"loops":1,"speed_scale":1,"start_index":0}),
            )
        };
        if !args.is_object() {
            return Err("回放选项必须是对象".into());
        }
        if args["program_speed"].is_null() && id.is_some() {
            args["program_speed"] = program["program_speed"].clone()
        }
        let opts: Options = serde_json::from_value(args.clone()).map_err(|_| "回放选项不正确")?;
        let mut points: Vec<Point> =
            serde_json::from_value(program["points"].clone()).map_err(|_| "点位格式不正确")?;
        if !(1..=999).contains(&opts.loops)
            || opts.start_index >= points.len()
            || !(0.1..=3.).contains(&opts.speed_scale)
            || opts
                .program_speed
                .is_some_and(|v| !(0.1..=100.).contains(&v))
        {
            return Err("点位列表为空，或回放选项超出限制".into());
        }
        for point in &mut points {
            point.validate()?;
            point.speed = opts.program_speed.unwrap_or(point.speed) * opts.speed_scale;
            point.validate()?;
        }
        let session = self.connected()?;
        task_ready(&session.read()?)?;
        let id = self.db.start(json!({"program":program,"options":args}))?;
        let task = Arc::new(Task {
            id: id.clone(),
            control: Mutex::new(Control::default()),
        });
        *self.task.lock().unwrap() = Some(task.clone());
        let app = self.clone();
        thread::spawn(move || {
            app.run(&task, &session, points, opts);
            *app.task.lock().unwrap() = None;
        });
        Ok(json!({"task_id":id}))
    }

    fn run(&self, task: &Task, session: &Session, points: Vec<Point>, options: Options) {
        let started = Instant::now();
        let mut progress =
            json!({"point_index":options.start_index,"loop_index":1,"completed_points":0});
        let event = |progress: &Value, state: &str, msg: &str| {
            let mut e = progress.clone();
            e["elapsed_ms"] = json!(started.elapsed().as_millis());
            e["state"] = json!(state);
            e["message"] = json!(msg);
            self.db.event(&task.id, e)
        };
        let result = (|| -> Result<()> {
            let mut done = 0;
            for pass in 1..=options.loops {
                progress["loop_index"] = json!(pass);
                for (index, point) in points.iter().enumerate().skip(options.start_index) {
                    task.wait(0)?;
                    progress["point_index"] = json!(index);
                    event(&progress, "running", "正在执行点位")?;
                    session.execute(point, || task.wait(0))?;
                    event(&progress, "dwelling", "正在执行点位停留")?;
                    task.wait(point.dwell_ms)?;
                    done += 1;
                    progress["completed_points"] = json!(done);
                }
            }
            task.check()
        })();
        let mut ctrl = task.control.lock().unwrap();
        let (state, msg) = match (ctrl.terminal, result.as_ref()) {
            (Some("canceled"), _) => ("canceled", "任务已取消，请核对现场"),
            (Some("stopped"), _) => ("stopped", "任务已停止，请核对现场"),
            (_, Err(e)) => ("failed", e.as_str()),
            (_, Ok(_)) => ("succeeded", "程序执行完成"),
        };
        ctrl.terminal = Some(state);
        drop(ctrl);
        if let Err(e) = event(&progress, state, msg) {
            eprintln!("保存任务结果失败：{e}")
        }
    }
}
