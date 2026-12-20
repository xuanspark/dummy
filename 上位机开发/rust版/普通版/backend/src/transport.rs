//! 串口工作线程独占句柄。控制请求按事务号并发等候，急停、暂停不占用运动互斥锁。
use crate::protocol::{query, urgent};
use chrono::Utc;
use serde_json::{json, Value};
use std::{
    collections::{HashMap, VecDeque},
    fs::{self, File},
    io::{ErrorKind, Read, Write},
    path::Path,
    sync::{
        atomic::{AtomicBool, AtomicU32, Ordering},
        mpsc, Arc, Mutex,
    },
    thread,
    time::{Duration, Instant},
};

type Result<T> = std::result::Result<T, String>;
type Answer = Result<Vec<String>>;

struct Request {
    id: u32,
    command: String,
    lines: Vec<String>,
    poll: bool,
    answer: mpsc::Sender<Answer>,
    deadline: Instant,
}

pub struct Pending {
    id: u32,
    command: String,
    started: Instant,
    timeout: Duration,
    reply: mpsc::Receiver<Answer>,
}
impl Pending {
    pub fn wait(self) -> Result<Value> {
        let lines = self
            .reply
            .recv_timeout(self.timeout + Duration::from_millis(100))
            .map_err(|_| "串口断开或等待事务超时，未重发")??;
        Ok(
            json!({"id":self.id,"command":self.command,"lines":lines,"elapsed_ms":self.started.elapsed().as_millis()}),
        )
    }
}

fn reply_tag(command: &str) -> &str {
    match command.split_whitespace().next().unwrap_or("") {
        "#STATUS" => "Status",
        "#ONLINE" => "Online",
        "#GETLIMIT" => "GetLimit",
        "#GETJPOS" => "GetJPos",
        "#GETLPOS" => "GetLPos",
        "#GETPID" => "GetPid",
        "#GETSPEED" => "GetSpeed",
        "#GETCMDMODE" => "GetCmdMode",
        "#SETPID" => "SetPid",
        "#SETLIMIT" => "SetLimit",
        "#OFFSET_J" => "OffsetJ",
        "#CMDMODE" => "CmdMode",
        "#REBOOT" => "Reboot",
        "#TEACH_POINT" => "TeachPoint",
        "!STOP" => "Stop",
        "!PAUSE" => "Pause",
        "!RESUME" => "Resume",
        "!START" => "Started",
        "!HOME" => "Home",
        "!RESET" => "Reset",
        "!CLOSE" => "Close",
        "!CALIBRATION" => "Calibration",
        "!TEACH_EDIT" => "TeachEdit",
        "!TEACH_DRAG" => "TeachDrag",
        "!TEACH_OFF" => "TeachOff",
        k if k.starts_with("!HD_") || k.starts_with("!RGB_") => &k[1..],
        k if k.starts_with('&') || k.starts_with('@') => "Move",
        _ => "",
    }
}

// 事务号相同仍须核对指令标签；状态和在线查询的首行 OK 不是完成标志。
fn complete(req: &Request, body: &str) -> Result<bool> {
    let mut fields = body.split_whitespace();
    let tag = fields.next().unwrap_or("");
    let Some(kind @ ("Begin" | "End" | "OK")) = fields.next() else {
        return Ok(false);
    };
    let invalid = || format!("应答与请求 {} 不符：{body}", req.command);
    if tag.is_empty() || tag != reply_tag(&req.command) {
        return Err(invalid());
    }
    if matches!(tag, "Status" | "Online" | "GetLimit") {
        let opening = if tag == "GetLimit" { "Begin" } else { "OK" };
        if req.lines.len() == 1 && kind == opening {
            return Ok(false);
        }
        if kind == "End"
            && fields.next().is_none()
            && req
                .lines
                .first()
                .is_some_and(|s| s.starts_with(&format!("{tag} {opening} ")))
        {
            return Ok(true);
        }
        return Err(invalid());
    }
    if kind != "OK" {
        return Err(invalid());
    }
    Ok(true)
}

// 急停会截断所有在它之前排队的写入；迟到回执只保留在原始日志。
fn retire_after_stop(pending: &mut HashMap<u32, Request>) {
    pending.retain(|_, r| {
        if query(&r.command) || r.command == "!STOP" {
            return true;
        }
        let _ = r.answer.send(Err("已请求急停，执行结果待核对".into()));
        false
    });
}

#[derive(Default)]
struct Journal {
    session: String,
    seq: u64,
    rows: VecDeque<Value>,
    sources: VecDeque<(u32, bool)>,
    file: Option<File>,
    error: Option<String>,
}
impl Journal {
    fn log(&mut self, direction: &str, text: &str, id: Option<u32>) {
        self.seq += 1;
        let source = match id.and_then(|n| self.sources.iter().rev().find(|(k, _)| *k == n)) {
            Some((_, true)) => "poll",
            Some((_, false)) => "operation",
            None => "device",
        };
        let row = json!({"seq":self.seq,"session_id":self.session,"at":Utc::now().to_rfc3339(),
            "direction":direction,"text":text,"transaction_id":id,"source":source});
        if let Some(f) = &mut self.file {
            if let Err(e) = writeln!(f, "{row}") {
                self.error = Some(format!("写入串口日志失败：{e}"))
            }
        }
        self.rows.push_back(row);
        if self.rows.len() > 1200 {
            self.rows.pop_front();
        }
    }
    fn receive(&mut self, pending: &mut HashMap<u32, Request>, line: &str) {
        let reply = line
            .strip_prefix("R:")
            .and_then(|s| s.split_once(' '))
            .and_then(|(id, body)| Some((id.parse::<u32>().ok()?, body)));
        self.log("rx", line, reply.map(|(n, _)| n));
        if let Some((n, body)) = reply {
            if let Some(req) = pending.get_mut(&n) {
                req.lines.push(body.into());
                let fail = body.contains("Error:")
                    || body.split_whitespace().any(|s| s == "Replaced")
                    || req.lines.len() > 512;
                let result = if fail {
                    Err(req.lines.join("；"))
                } else {
                    complete(req, body)
                };
                if !matches!(result, Ok(false)) {
                    let req = pending.remove(&n).unwrap();
                    let _ = req.answer.send(result.map(|_| req.lines));
                }
            }
        }
    }
}
pub struct Link {
    sender: mpsc::SyncSender<Request>,
    urgent: mpsc::Sender<Request>,
    journal: Arc<Mutex<Journal>>,
    counter: AtomicU32,
    alive: Arc<AtomicBool>,
    worker: Mutex<Option<thread::JoinHandle<()>>>,
    pub session: String,
}
impl Drop for Link {
    fn drop(&mut self) {
        self.close();
    }
}
impl Link {
    pub fn close(&self) {
        self.alive.store(false, Ordering::Release);
        if let Some(worker) = self.worker.lock().unwrap().take() {
            let _ = worker.join();
        }
    }
    pub fn open(port: &str, baud: u32, dir: &Path) -> Result<Self> {
        let mut serial = serialport::new(port, baud)
            .timeout(Duration::from_millis(12))
            .open()
            .map_err(|e| format!("无法打开串口 {port}，请检查设备和端口占用：{e}"))?;
        let session = format!("{}-{}", std::process::id(), Utc::now().timestamp_micros());
        let folder = dir.join("serial").join(&session);
        fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
        let file = File::create_new(folder.join("serial.jsonl")).map_err(|e| e.to_string())?;
        let journal = Arc::new(Mutex::new(Journal {
            session: session.clone(),
            file: Some(file),
            ..Journal::default()
        }));
        let alive = Arc::new(AtomicBool::new(true));
        let (sender, rx) = mpsc::sync_channel::<Request>(16);
        let (urgent, priority) = mpsc::channel::<Request>();
        let logs = journal.clone();
        let live = alive.clone();
        let worker = thread::spawn(move || {
            let mut pending = HashMap::<u32, Request>::new();
            let mut stop_id = 0;
            let mut buffer = [0; 4096];
            let mut partial = Vec::new();
            let result = (|| -> Result<()> {
                while live.load(Ordering::Acquire) {
                    if let Ok(req) = priority.try_recv().or_else(|_| rx.try_recv()) {
                        if req.command == "!STOP" {
                            stop_id = stop_id.max(req.id);
                            retire_after_stop(&mut pending);
                        } else if req.id < stop_id && !query(&req.command) {
                            let _ = req.answer.send(Err("急停前的待发指令已取消".into()));
                            continue;
                        }
                        if Instant::now() >= req.deadline {
                            let _ = req.answer.send(Err("等待发送超时，未下发".into()));
                            continue;
                        }
                        let frame = format!("T:{} {}", req.id, req.command);
                        {
                            let mut log = logs.lock().unwrap();
                            log.sources.push_back((req.id, req.poll));
                            if log.sources.len() > 1200 {
                                log.sources.pop_front();
                            }
                            log.log("tx", &frame, Some(req.id));
                        }
                        pending.insert(req.id, req);
                        serial
                            .write_all(format!("{frame}\n").as_bytes())
                            .map_err(|e| format!("串口发送失败：{e}"))?;
                    }
                    pending.retain(|&id, req| {
                        if Instant::now() < req.deadline {
                            return true;
                        }
                        let error = "设备应答超时，结果待核对；未自动重发";
                        logs.lock().unwrap().log("error", error, Some(id));
                        let _ = req.answer.send(Err(error.into()));
                        false
                    });
                    let size = match serial.read(&mut buffer) {
                        Ok(size) => size,
                        Err(e)
                            if matches!(e.kind(), ErrorKind::TimedOut | ErrorKind::Interrupted) =>
                        {
                            continue
                        }
                        Err(e) => return Err(format!("串口连接中断：{e}")),
                    };
                    for &byte in &buffer[..size] {
                        if byte == b'\n' {
                            let line = String::from_utf8_lossy(&partial);
                            logs.lock()
                                .unwrap()
                                .receive(&mut pending, line.trim_end_matches('\r'));
                            partial.clear();
                        } else if partial.len() < 16384 {
                            partial.push(byte)
                        } else {
                            return Err("设备单行返回过长".into());
                        }
                    }
                }
                Ok(())
            })();
            live.store(false, Ordering::Release);
            let reason = result.err().unwrap_or_else(|| "串口已断开".into());
            let mut log = logs.lock().unwrap();
            log.error = Some(reason.clone());
            log.log("error", &reason, None);
            for req in pending.into_values() {
                let _ = req.answer.send(Err(reason.clone()));
            }
        });
        Ok(Self {
            sender,
            urgent,
            journal,
            alive,
            worker: Mutex::new(Some(worker)),
            session,
            counter: AtomicU32::new((Utc::now().timestamp_millis() % 1_000_000_000) as u32),
        })
    }
    pub fn live(&self) -> bool {
        self.alive.load(Ordering::Acquire)
    }
    pub fn logs(&self, after: u64) -> Value {
        let j = self.journal.lock().unwrap();
        let rows: Vec<_> = j
            .rows
            .iter()
            .filter(|r| r["seq"].as_u64().unwrap() > after)
            .collect();
        json!({"entries":rows,"cursor":j.seq,"session_id":j.session,"error":j.error})
    }
    pub fn request(&self, command: &str, poll: bool, secs: u64) -> Result<Value> {
        self.begin(command, poll, secs)?.wait()
    }
    pub fn begin(&self, command: &str, poll: bool, secs: u64) -> Result<Pending> {
        if !self.live() {
            return Err("串口已断开".into());
        }
        if command.is_empty()
            || command.len() > 127
            || !command.bytes().all(|c| (32..=126).contains(&c))
        {
            return Err("串口指令只能是单行 ASCII".into());
        }
        let started = Instant::now();
        let id = self.counter.fetch_add(1, Ordering::Relaxed) + 1;
        let (tx, rx) = mpsc::channel();
        let timeout = Duration::from_secs(secs);
        let req = Request {
            command: command.into(),
            poll,
            id,
            lines: vec![],
            answer: tx,
            deadline: started + timeout,
        };
        if urgent(command) {
            self.urgent.send(req).map_err(|_| "串口已断开")?;
        } else {
            self.sender.try_send(req).map_err(|_| "串口繁忙或已断开")?;
        }
        Ok(Pending {
            id,
            command: command.into(),
            started,
            timeout,
            reply: rx,
        })
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn emergency_stop_retires_motion_but_preserves_live_poll() {
        let mut pending = HashMap::new();
        let mut receive = vec![];
        for (id, cmd) in [(1, "#STATUS"), (2, "!HOME"), (3, "!RESUME")] {
            let (answer, rx) = mpsc::channel();
            receive.push(rx);
            pending.insert(
                id,
                Request {
                    id,
                    command: cmd.into(),
                    poll: false,
                    answer,
                    lines: vec![],
                    deadline: Instant::now(),
                },
            );
        }
        retire_after_stop(&mut pending);
        let mut log = Journal::default();
        log.receive(&mut pending, "R:2 Home OK STATE:NORMAL");
        log.receive(&mut pending, "R:1 Status OK STATE:EMERGENCY_STOP");
        log.receive(&mut pending, "R:1 Status End");
        assert!(receive[0].recv().unwrap().is_ok());
        assert!(receive[1].recv().unwrap().is_err());
        assert!(receive[2].recv().unwrap().is_err());
    }
    #[test]
    fn same_transaction_wrong_tag_or_missing_header_cannot_succeed() {
        let mut log = Journal::default();
        for (command, body) in [
            ("!HOME", "Close OK STATE:NORMAL"),
            ("!STOP", "Pause OK STATE:PAUSED"),
            ("#STATUS", "Status End"),
            ("#GETLIMIT", "GetLimit End"),
            ("#ONLINE 1", "Online End"),
            ("#GETPID 2", "SetPid OK node=2"),
            ("!HD_POS 15", "HD_O OK STATE:NORMAL"),
        ] {
            let (answer, rx) = mpsc::channel();
            let mut pending = HashMap::from([(
                7,
                Request {
                    id: 7,
                    command: command.into(),
                    poll: false,
                    answer,
                    lines: vec![],
                    deadline: Instant::now(),
                },
            )]);
            log.receive(&mut pending, &format!("R:7 {body}"));
            assert!(rx.try_recv().unwrap().is_err(), "{command}");
        }
    }
    #[test]
    fn transactions_interleave_and_replacements_are_not_success() {
        let mut log = Journal::default();
        let mut pending = HashMap::new();
        let mut receive = vec![];
        for (id, cmd) in [(1, "#STATUS"), (2, "!STOP"), (3, "!HOME")] {
            let (answer, rx) = mpsc::channel();
            receive.push(rx);
            pending.insert(
                id,
                Request {
                    id,
                    command: cmd.into(),
                    poll: false,
                    answer,
                    lines: vec![],
                    deadline: Instant::now(),
                },
            );
        }
        log.receive(&mut pending, "R:1 Status OK STATE:NORMAL");
        log.receive(&mut pending, "R:2 Stop OK STATE:EMERGENCY_STOP");
        log.receive(&mut pending, "R:3 Home Replaced MODE:2");
        log.receive(&mut pending, "R:4 Status End");
        assert!(receive[0].try_recv().is_err());
        log.receive(&mut pending, "R:1 Status End");
        assert_eq!(receive[0].recv().unwrap().unwrap().len(), 2);
        assert_eq!(receive[1].recv().unwrap().unwrap().len(), 1);
        assert!(receive[2].recv().unwrap().is_err());
        assert!(pending.is_empty());
    }
}
