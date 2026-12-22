//! 串口会话、状态采样和保护策略。连接时仅查询，不发送使能、运动或配置。
use super::{offline, ports, protocol::*, store::Point, transport::Link};
use serde_json::{json, Value};
use std::{
    path::Path,
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex,
    },
    thread,
    time::{Duration, Instant},
};

type Result<T> = std::result::Result<T, String>;

pub fn ready(s: &Value) -> Result<()> {
    if s["connected"] != true
        || s["requires_review"] == true
        || s["active"] != false
        || s["queue"] != 0
        || s["fault"] != "none"
    {
        return Err("设备未连接、结果待核对、存在故障或仍在执行任务".into());
    }
    if !s["nodes"].as_array().is_some_and(|nodes| {
        (1..=6).all(|id| {
            nodes.iter().find(|n| n["id"] == id).is_some_and(|n| {
                n["online"] == true && n["age_ms"].as_u64().is_some_and(|age| age <= 250)
            })
        })
    }) {
        return Err("请核对七个节点的在线状态和反馈时间".into());
    }
    Ok(())
}
pub fn task_ready(s: &Value) -> Result<()> {
    ready(s)?;
    if s["enabled"] != true || s["state"] != "NORMAL" || s["teach_mode"] != "OFF" {
        return Err("请先启动机械臂并退出示教".into());
    }
    Ok(())
}
fn prepare(s: &Value) -> Result<()> {
    task_ready(s)?;
    if !at(s, &HOME) {
        return Err("示教起点必须为 HOME，请先回到工作姿态".into());
    }
    Ok(())
}
fn before(k: &str, s: &Value) -> Result<()> {
    ready(s)?;
    if k.starts_with("!TEACH_") {
        if s["teach_point_supported"] != true {
            return Err("主控不支持示教子模式".into());
        }
        if s["teaching"] != true {
            if k == "!TEACH_OFF" {
                return Err("当前未进入示教".into());
            }
            prepare(s)?;
        } else if k == "!TEACH_DRAG" && !at(s, &HOME) {
            return Err("请先回到 HOME 后再进入拖动示教".into());
        }
        return Ok(());
    }
    if matches!(
        k,
        "!HD_O" | "!HD_C" | "!HD_EN" | "!HD_DIS" | "!HD_POS" | "!HD_ZERO" | "!HD_I"
    ) && s["hand_online"] != true
    {
        return Err("手爪节点离线，已禁用手爪功能".into());
    }
    if k.starts_with('&') || k.starts_with('@') {
        let parts: Vec<_> = k[1..].split(',').collect();
        let has_hand = k.starts_with('&') && parts.len() == 8;
        if s["enabled"] != true
            || (has_hand && (s["group8"] != true || s["hand_online"] != true))
            || !((s["state"] == "NORMAL" && s["teach_mode"] == "OFF")
                || (s["state"] == "TEACHING" && s["teach_mode"] == "EDIT"))
        {
            return Err("请确认机械臂已使能、主控支持八字段，且处于正常或编辑示教模式".into());
        }
        return Ok(());
    }
    if s["state"] != "NORMAL" || s["teach_mode"] != "OFF" {
        return Err("请退出示教并检查主控状态".into());
    }
    if k == "!DISABLE" {
        return Ok(());
    }
    if maintenance(k) {
        if s["enabled"] != false || s["hand_enabled"] == true {
            return Err("维护前请先确认机械臂和手爪已失能".into());
        }
        if s["hand_online"] == true
            && !s["nodes"].as_array().is_some_and(|nodes| {
                nodes
                    .iter()
                    .find(|node| node["id"] == 7)
                    .is_some_and(|node| {
                        node["online"] == true
                            && node["age_ms"].as_u64().is_some_and(|age| age <= 250)
                    })
            })
        {
            return Err("请核对手爪节点在线状态和反馈时间".into());
        }
    } else if k != "!START" && s["enabled"] != true {
        return Err("请先启动机械臂".into());
    }
    if k == "!HD_POS" && s["hand_reference"] != true {
        return Err("手爪开度参考未就绪，请核对启动反馈".into());
    }
    Ok(())
}

struct Sample {
    data: Value,
    at: Option<Instant>,
    operation: Value,
}

// 只在入队和更新复核标记时持锁，等待回执或轮询期间仍可立即急停。
#[derive(Default)]
struct Review {
    required: bool,
    generation: u64,
    stopping: usize,
}
impl Review {
    fn raise(&mut self) {
        self.generation += 1;
        self.required = true;
    }
    fn check(&self, generation: u64, resume: bool) -> Result<()> {
        if self.generation != generation || self.stopping != 0 || (!resume && self.required) {
            return Err("急停或操作结果待核对，已中止指令".into());
        }
        Ok(())
    }
    fn clear(&mut self, generation: u64) -> Result<()> {
        self.check(generation, true)?;
        self.required = false;
        Ok(())
    }
}

fn can_resume(s: &Value) -> Result<bool> {
    let stopped = s["state"] == "EMERGENCY_STOP";
    if s["requires_review"] == true && !stopped {
        return Err("上次操作结果待复核，请核对设备后重新建立连接".into());
    }
    if s["fault"] != "none"
        || s["teach_mode"] != "OFF"
        || s["teaching"] != false
        || (stopped && (s["active"] != false || s["queue"] != 0))
    {
        return Err("存在保留的动作、示教或故障，不能自动恢复".into());
    }
    Ok(stopped)
}

fn failure_requires_review(error: &str) -> bool {
    // 设备明确返回 Command Error 时，命令没有被接受，不会留下未知运动结果。
    !(error.contains("Command Error:")
        && !error.contains("Accepted")
        && !error.contains("Task Executing"))
}

fn resumed(s: &Value, stopped: bool) -> Result<()> {
    if s["state"] != "NORMAL"
        || s["fault"] != "none"
        || s["teach_mode"] != "OFF"
        || (stopped && (s["active"] != false || s["queue"] != 0))
    {
        return Err("恢复后的设备状态异常，请核对现场".into());
    }
    Ok(())
}

pub struct Session {
    link: Link,
    port: String,
    baud: u32,
    state: Mutex<Sample>,
    refresh: Mutex<()>,
    review: Mutex<Review>,
    reconnect: AtomicBool,
    started: Instant,
}
impl Session {
    pub fn connect(p: &Value, folder: &Path) -> Result<Arc<Self>> {
        let name = p["port"].as_str().ok_or("请选择已识别的串口")?;
        let baud = match p.get("baudrate") {
            None => 115200,
            Some(v) => v
                .as_u64()
                .and_then(|v| u32::try_from(v).ok())
                .filter(|v| *v > 0)
                .ok_or("无效波特率")?,
        };
        if !ports()?["ports"]
            .as_array()
            .unwrap()
            .iter()
            .any(|row| row["device"] == name)
        {
            return Err("请选择已识别的 REF 串口".into());
        }
        let session = Arc::new(Self {
            link: Link::open(name, baud, folder)?,
            port: name.into(),
            baud,
            state: Mutex::new(Sample {
                data: offline(),
                at: None,
                operation: Value::Null,
            }),
            refresh: Mutex::new(()),
            review: Mutex::new(Review::default()),
            reconnect: AtomicBool::new(false),
            started: Instant::now(),
        });
        session.read()?;
        let weak = Arc::downgrade(&session);
        thread::spawn(move || {
            let mut period = 400;
            loop {
                thread::sleep(Duration::from_millis(period));
                let Some(s) = weak.upgrade() else { break };
                if !s.live() || s.reconnect.load(Ordering::Acquire) {
                    break;
                }
                period = match s.read() {
                    Ok(v) if v["active"] == true || v["teaching"] == true => 100,
                    Ok(v) if v["enabled"] == true => 200,
                    Ok(_) => 500,
                    Err(e) => {
                        s.state.lock().unwrap().data["last_error"] = json!(e);
                        400
                    }
                }
            }
        });
        Ok(session)
    }
    pub fn live(&self) -> bool {
        self.link.live()
    }
    pub fn close(&self) {
        self.link.close();
    }
    pub fn status(&self) -> Value {
        let state = self.state.lock().unwrap();
        let mut data = state.data.clone();
        let elapsed = state.at.map(|t| t.elapsed().as_millis());
        let reconnect = self.reconnect.load(Ordering::Acquire);
        data["status_age_ms"] = json!(elapsed);
        data["connected"] = json!(!reconnect && self.live() && elapsed.is_some_and(|ms| ms < 3000));
        data["port_open"] = json!(self.live());
        data["requires_reconnect"] = json!(reconnect);
        data["requires_review"] = json!(self.review.lock().unwrap().required);
        data["operation"] = state.operation.clone();
        data
    }
    pub fn logs(&self, after: u64) -> Value {
        self.link.logs(after)
    }
    pub fn read(&self) -> Result<Value> {
        let _guard = self.refresh.lock().unwrap();
        self.read_locked()
    }
    fn read_locked(&self) -> Result<Value> {
        if self.reconnect.load(Ordering::Acquire) {
            return Err("请重新连接后核验".into());
        }
        let pos = self.link.request("#GETJPOS", true, 2)?;
        let raw = self.link.request("#STATUS", true, 2)?;
        let mut data = decode(&pos, &raw)?;
        data["log_session_id"] = json!(self.link.session);
        data["port"] = json!(self.port);
        data["baudrate"] = json!(self.baud);
        data["sample_ms"] = json!(self.started.elapsed().as_millis());
        {
            let mut s = self.state.lock().unwrap();
            data["sample_seq"] = json!(s.data["sample_seq"].as_u64().unwrap_or_default() + 1);
            s.data = data;
            s.at = Some(Instant::now());
        }
        Ok(self.status())
    }
    pub fn prepare(&self) -> Result<Value> {
        prepare(&self.read()?)?;
        Ok(json!({"ready":true,"simulation":false}))
    }
    pub fn capture(&self, origin: bool) -> Result<Value> {
        let state = self.read()?;
        ready(&state)?;
        if state["teaching"] != true {
            return Err("请先进入示教".into());
        }
        let mut sample = point(&self.link.request("#TEACH_POINT", false, 2)?)?;
        if sample["teach_mode"] != state["teach_mode"] {
            return Err("示教模式已变化，请重新读取".into());
        }
        if origin {
            if !at(&sample, &HOME) {
                return Err("请先回到 HOME".into());
            }
            sample["measured_joints_deg"] = sample["joints_deg"].clone();
            sample["joints_deg"] = json!(HOME);
        }
        Ok(sample)
    }
    pub fn teach(&self, p: &Value) -> Result<Value> {
        let enabled = p["enabled"].as_bool().ok_or("缺少示教开关")?;
        let mode = p["mode"]
            .as_str()
            .unwrap_or(if enabled { "DRAG" } else { "OFF" });
        if !matches!(mode, "EDIT" | "OFF" | "DRAG") || enabled == (mode == "OFF") {
            return Err("示教模式与开关不一致".into());
        }
        if mode == "DRAG" && p["supported_by_operator"] != true {
            return Err("请先扶稳并确认，再进入拖动示教".into());
        }
        self.command(&format!("!TEACH_{mode}"))?;
        Ok(self.status())
    }
    fn tracked(&self, cmd: &str, operation: impl FnOnce() -> Result<Value>) -> Result<Value> {
        let start = Instant::now();
        self.state.lock().unwrap().operation = json!({"state":"waiting","command":cmd,"started_at":chrono::Utc::now().to_rfc3339(),"elapsed_s":0});
        let result = operation();
        let status = match &result {
            Err(error) => {
                if failure_requires_review(error) {
                    self.review.lock().unwrap().raise();
                }
                "failed"
            }
            Ok(r) if r["verified"] == false => "unverified",
            Ok(_) => "succeeded",
        };
        let mut state = self.state.lock().unwrap();
        state.operation["elapsed_s"] = json!(start.elapsed().as_secs_f64());
        state.operation["state"] = json!(status);
        state.operation["error"] = json!(result.as_ref().err());
        result
    }
    fn checked_request(&self, generation: u64, cmd: &str, secs: u64) -> Result<Value> {
        let pending = {
            let review = self.review.lock().unwrap();
            review.check(generation, cmd == "!RESUME")?;
            self.link.begin(cmd, false, secs)?
        };
        pending.wait()
    }
    pub fn interrupt(&self, cmd: &str) -> Result<Value> {
        match cmd {
            "!STOP" => {
                {
                    let mut review = self.review.lock().unwrap();
                    review.raise();
                    review.stopping += 1;
                }
                let result = self.link.request(cmd, false, 5).and_then(|reply| {
                    if lines(&reply) != ["Stop OK STATE:EMERGENCY_STOP"]
                        || self.read()?["state"] != "EMERGENCY_STOP"
                    {
                        return Err("急停状态未通过回读核验，请立即核对现场".into());
                    }
                    Ok(reply)
                });
                self.review.lock().unwrap().stopping -= 1;
                result
            }
            "!PAUSE" => {
                let reply = self.link.request(cmd, false, 5)?;
                if !matches!(
                    lines(&reply).as_slice(),
                    ["Pause OK STATE:PAUSED" | "Pause OK STATE:PAUSE_PENDING"]
                ) || !matches!(
                    self.read()?["state"].as_str(),
                    Some("PAUSED" | "PAUSE_PENDING")
                ) {
                    return Err("暂停状态未通过回读核验，请核对现场".into());
                }
                Ok(reply)
            }
            "!RESUME" => {
                let generation = {
                    let review = self.review.lock().unwrap();
                    review.check(review.generation, true)?;
                    review.generation
                };
                let _guard = self.refresh.lock().unwrap();
                let stopped = can_resume(&self.read_locked()?)?;
                let result = self.checked_request(generation, cmd, 5).and_then(|reply| {
                    if !matches!(lines(&reply).as_slice(), [s] if s.ends_with(" STATE:NORMAL")) {
                        return Err("恢复应答异常，请核对现场".into());
                    }
                    resumed(&self.read_locked()?, stopped)?;
                    self.review.lock().unwrap().clear(generation)?;
                    Ok(reply)
                });
                if result.is_err() {
                    self.review.lock().unwrap().raise();
                }
                result
            }
            _ => Err("不支持的中断指令".into()),
        }
    }
    pub fn command(&self, cmd: &str) -> Result<Value> {
        let tokens: Vec<_> = cmd.split_whitespace().collect();
        let k = tokens[0];
        if urgent(cmd) {
            return self.interrupt(cmd);
        }
        if self.reconnect.load(Ordering::Acquire) {
            return Err("请断开并重新连接".into());
        }
        if query(cmd) {
            let mut result = self.link.request(cmd, false, 8)?;
            if matches!(k, "#GETPID" | "#GETLIMIT") {
                check_parameters(cmd, &result)?
            }
            if k == "#TEACH_POINT" {
                result["point"] = point(&result)?
            }
            return Ok(result);
        }
        let generation = self.review.lock().unwrap().generation;
        before(k, &self.read()?)?;
        self.tracked(cmd, || {
            let reboot = k == "#REBOOT" || cmd == "#OFFSET_J all";
            let _refresh = if reboot {
                Some(self.refresh.lock().unwrap())
            } else {
                None
            };
            let mut reply = self.checked_request(
                generation,
                cmd,
                if maintenance(k) && k != "!HD_ZERO" {
                    8
                } else {
                    90
                },
            )?;
            if reboot {
                let reconnect = (k == "#OFFSET_J" && tokens.get(1) == Some(&"all"))
                    || tokens.len() == 1
                    || tokens[1].parse::<u8>() == Ok(0);
                if reconnect {
                    self.reconnect.store(true, Ordering::Release);
                    self.review.lock().unwrap().raise();
                }
                if k == "#REBOOT" && lines(&reply) != ["Reboot OK"] {
                    return Err("重启应答错误".into());
                }
                reply["requires_reconnect"] = json!(reconnect);
                reply["auto_reconnect"] = json!(reconnect);
                reply["verified"] = json!(false);
                return Ok(reply);
            }
            let s = self.read()?;
            if s["fault"] != "none" {
                return Err("收到设备故障，请核对现场".into());
            }
            let ok = match k {
                "!CLOSE" => {
                    s["enabled"] == false
                        && s["active"] == false
                        && s["queue"] == 0
                        && at(&s, &REST)
                }
                "!HOME" => s["enabled"] == true && s["homed"] == true && at(&s, &HOME),
                "!RESET" => at(&s, &REST),
                "!START" => s["enabled"] == true,
                "!TEACH_EDIT" | "!TEACH_OFF" | "!TEACH_DRAG" => {
                    s["teach_mode"] == k[7..]
                        && s["teaching"] == (k != "!TEACH_OFF")
                        && s["enabled"] == (k != "!TEACH_DRAG")
                }
                "!RGB_ON" | "!RGB_OFF" => s["rgb_enabled"] == (k == "!RGB_ON"),
                "!RGB_MODE" | "!RGB_CUSTOM" => {
                    s["rgb_mode"]
                        == if k == "!RGB_CUSTOM" {
                            8
                        } else {
                            tokens[1].parse::<u8>().unwrap()
                        }
                }
                "!HD_POS" => s["hand_percent"]
                    .as_f64()
                    .is_some_and(|x| (x - tokens[1].parse::<f64>().unwrap()).abs() <= 2.0),
                "#SETLIMIT" | "#SETPID" => {
                    let node = tokens[1].parse::<u8>().unwrap();
                    let expected = if k == "#SETPID" {
                        format!("SetPid OK node={node}")
                    } else {
                        format!("SetLimit OK node={node} saved=1 verified=1")
                    };
                    lines(&reply).last() == Some(&expected.as_str())
                }
                _ => true,
            };
            if !ok {
                return Err("命令已应答，但回读状态与请求不符".into());
            }
            if k.starts_with('&') {
                before(k, &s)?;
                check_group(cmd, &reply, &s)?
            }
            if k.starts_with('@') {
                before(k, &s)?;
                check_cartesian(cmd, &reply, &s)?
            }
            if k.starts_with("!RGB_") {
                reply["rgb_enabled"] = s["rgb_enabled"].clone();
                reply["rgb_mode"] = s["rgb_mode"].clone();
            }
            Ok(reply)
        })
    }
    pub fn execute(&self, p: &Point, check: impl Fn() -> Result<()>) -> Result<()> {
        p.validate()?;
        let generation = self.review.lock().unwrap().generation;
        let state = self.read()?;
        task_ready(&state)?;
        let target = match p.hand_action.as_str() {
            "percent" if state["hand_reference"] != true => return Err("手爪开度参考未就绪".into()),
            "percent" => Some((
                p.hand_percent.round_ties_even(),
                format!("!HD_POS {}", p.hand_percent.round_ties_even() as u8),
            )),
            "open" => Some((100., "!HD_O".into())),
            "close" => Some((0., "!HD_C".into())),
            _ => None,
        };
        let args = p
            .joints_deg
            .iter()
            .chain([&p.speed])
            .map(|v| format!("{v:.2}"))
            .collect::<Vec<_>>()
            .join(",");
        let cmd = format!("&{args}");
        check()?;
        self.tracked(&cmd, || {
            let send = |cmd: &str| -> Result<Value> {
                check()?;
                match self.checked_request(generation, cmd, 90) {
                    Err(e) if e.contains("超时") => {
                        let _ = self.interrupt("!STOP");
                        Err(e)
                    }
                    result => result,
                }
            };
            let result = send(&cmd)?;
            check()?;
            let mut actual = self.read()?;
            task_ready(&actual)?;
            if !at(&actual, &p.joints_deg) {
                return Err("六轴回读误差超过 0.5°".into());
            }
            if let Some((percent, hand)) = target {
                let current = actual["hand_percent"].as_f64();
                if p.hand_action == "percent"
                    && (current.is_none() || actual["hand_reference"] != true)
                {
                    return Err("手爪开度参考或反馈无效".into());
                }
                if current.is_none_or(|v| v.round_ties_even() != percent)
                    || (hand == "!HD_O" && actual["hand_reference"] != true)
                {
                    send(&hand)?;
                    actual = self.read()?;
                }
                if actual["hand_percent"]
                    .as_f64()
                    .is_none_or(|v| (v - percent).abs() > 2.)
                    || !at(&actual, &p.joints_deg)
                {
                    return Err("手爪或关节位置未通过回读核验".into());
                }
            }
            Ok(result)
        })?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn stop_during_resume_blocks_late_writes_and_review_clear() {
        let mut review = Review::default();
        let earlier = review.generation;
        review.raise();
        review.stopping += 1;
        assert!(review.check(review.generation, true).is_err());
        review.stopping -= 1;
        assert!(review.clear(earlier).is_err());
        assert!(review.required);
        assert!(review.check(review.generation, false).is_err());
        assert!(review.clear(review.generation).is_ok());
        assert!(review.check(earlier, false).is_err());
    }
    #[test]
    fn resume_may_continue_paused_motion_but_never_residual_emergency_motion() {
        let mut s = json!({"state":"EMERGENCY_STOP","requires_review":true,"fault":"none",
            "teach_mode":"OFF","teaching":false,"active":false,"queue":0});
        assert!(can_resume(&s).unwrap());
        for (key, value) in [
            ("active", json!(true)),
            ("queue", json!(1)),
            ("teach_mode", json!("DRAG")),
            ("fault", json!("stalled")),
        ] {
            let mut invalid = s.clone();
            invalid[key] = value;
            assert!(can_resume(&invalid).is_err());
            invalid["state"] = json!("NORMAL");
            assert!(resumed(&invalid, true).is_err());
        }
        s["state"] = json!("PAUSE_PENDING");
        s["requires_review"] = json!(false);
        s["active"] = json!(true);
        assert!(!can_resume(&s).unwrap());
        s["state"] = json!("NORMAL");
        assert!(resumed(&s, false).is_ok());
    }
    #[test]
    fn explicit_command_rejection_does_not_lock_following_commands() {
        assert!(!failure_requires_review("Command Error: bad_args"));
        assert!(!failure_requires_review("Command Error: rest_required"));
        assert!(failure_requires_review("Started Accepted Q:1；Task Executing；Started Error: task_failed"));
        assert!(failure_requires_review("设备应答超时，结果待核对；未自动重发"));
    }
    #[test]
    fn maintenance_requires_fresh_disabled_nodes() {
        let mut lines = vec![
            "Status OK STATE:NORMAL HAND_CAL:1 CLOSED:0 OPENED:-200".to_owned(),
            "FW:1.11.5 HAND_PAIR:2 TEACH_MODE:OFF HAND_REF:1".into(),
            "FAULT:none".into(),
            "ENABLED:0 HOMED:0 ACTIVE:0 QUEUE:0".into(),
        ];
        for id in 1..=6 {
            lines.push(format!("J[{id}] OL age=4ms angle=0.00"))
        }
        lines.extend(["HD[7] OL age=20ms angle=-50".into(), "Status End".into()]);
        let pos = json!({"lines":["GetJPos OK 0 -75 180 0 0 0 H:0:75.00"]});
        let mut s = decode(&pos, &json!({"lines":lines})).unwrap();
        assert_eq!(s["hand_percent"], 25.);
        assert!(before("#SETLIMIT", &s).is_ok());
        s["enabled"] = json!(true);
        assert!(before("#SETLIMIT", &s).is_err());
        assert!(before("!TEACH_EDIT", &s).is_err());
        s["enabled"] = json!(false);
        s["nodes"][6]["age_ms"] = json!(251);
        assert!(before("#SETLIMIT", &s).is_err());
    }
    #[test]
    fn offline_hand_allows_six_axis_motion_only() {
        let mut s = json!({
            "connected": true,
            "requires_review": false,
            "active": false,
            "queue": 0,
            "fault": "none",
            "nodes": (1..=6).map(|id| json!({"id":id,"online":true,"age_ms":1})).collect::<Vec<_>>(),
            "enabled": true,
            "homed": true,
            "state": "NORMAL",
            "teach_mode": "OFF",
            "hand_online": false,
            "group8": false,
            "hand_enabled": false,
            "hand_reference": false
        });
        assert!(before("&0,0,90,0,0,0,10", &s).is_ok());
        assert!(before("@1,2,3,4,5,6,10", &s).is_ok());
        s["homed"] = json!(false);
        assert!(before("&0,0,90,0,0,0,10", &s).is_ok());
        assert!(before("&0,0,90,0,0,0,1:50,10", &s).is_err());
        assert!(before("!HD_O", &s).is_err());
    }
}
