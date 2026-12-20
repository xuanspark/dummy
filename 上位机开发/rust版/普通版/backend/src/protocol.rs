//! REF 事务参数校验、状态解析、示教组及采点回读。运动命令只有两种生成入口。
use super::LIMITS;
use serde_json::{json, Value};
use std::collections::HashSet;

type Result<T> = std::result::Result<T, String>;
pub const HOME: [f64; 6] = [0., 0., 90., 0., 0., 0.];
pub const REST: [f64; 6] = [0., -75., 180., 0., 0., 0.];
const READ: &[&str] = &[
    "#GETJPOS",
    "#GETLPOS",
    "#GETCMDMODE",
    "#GETSPEED",
    "#GETPID",
    "#GETLIMIT",
    "#STATUS",
    "#ONLINE",
    "#TEACH_POINT",
];
const DIRECT: &[&str] = &[
    "!STOP",
    "!PAUSE",
    "!RESUME",
    "!START",
    "!HOME",
    "!RESET",
    "!CLOSE",
    "!HD_O",
    "!HD_C",
    "!HD_DIS",
    "!HD_EN",
    "!HD_ZERO",
    "!CALIBRATION",
    "!RGB_ON",
    "!RGB_OFF",
    "!TEACH_EDIT",
    "!TEACH_OFF",
];
const PID: &[&str] = &["KP", "KI", "KD", "KV"];
const BOUNDS: &[&str] = &["ACC", "SPEED", "CURRENT"];

pub fn query(c: &str) -> bool {
    READ.contains(&c.split_whitespace().next().unwrap_or(""))
}
pub fn urgent(c: &str) -> bool {
    matches!(c, "!STOP" | "!PAUSE" | "!RESUME")
}
pub fn maintenance(k: &str) -> bool {
    matches!(
        k,
        "#SETLIMIT"
            | "#SETPID"
            | "#CMDMODE"
            | "#REBOOT"
            | "#OFFSET_J"
            | "!HD_I"
            | "!HD_ZERO"
            | "!RGB_MODE"
            | "!RGB_CUSTOM"
            | "!RGB_ON"
            | "!RGB_OFF"
    )
}

pub fn catalog() -> Value {
    let mut commands:Vec<_>=READ.iter().chain(DIRECT).map(|k|{
        let readonly=query(k);
        json!({"name":k,"readonly":readonly,"example":k,"description":if readonly{"只读设备查询"}else{"设备控制指令，执行前需确认"}})
    }).collect();
    for (name, args, hint) in [
        ("!HD_POS", " 50", "手爪开度百分比"),
        ("!HD_I", " 0.5", "手爪电流，单位 A"),
        ("!RGB_MODE", " 1", "灯效模式 0～11"),
        ("!RGB_CUSTOM", " 100 130 255", "自定义颜色"),
        ("#CMDMODE", " 1", "命令模式 1～4"),
        ("#SETPID", " 1 KP 30", "写入节点控制参数"),
        ("#SETLIMIT", " 1 SPEED 5", "写入节点运动限制"),
        ("#OFFSET_J", " 1", "写入节点零偏"),
        ("#REBOOT", " 1", "重启指定节点"),
        ("&", "0.00,0.00,90.00,0.00,0.00,0.00,1:50,10.00", "六轴关节角、手爪、速度"),
    ] {
        commands.push(json!({"name":name,"readonly":false,"example":format!("{name}{args}"),"description":hint}));
    }
    json!({"commands":commands})
}

fn uint(s: &str, min: u32, max: u32) -> bool {
    s.bytes().all(|c| c.is_ascii_digit())
        && s.parse::<u32>().is_ok_and(|n| (min..=max).contains(&n))
}
fn number(s: &str, min: f64, max: f64) -> bool {
    s.parse::<f64>().is_ok_and(|n| (min..=max).contains(&n))
}
fn parameter(name: &str, axis: &str, v: &[&str]) -> bool {
    if !uint(axis, 1, 7) {
        return false;
    }
    let keys = if name == "#SETPID" { PID } else { BOUNDS };
    let valid = |k: &str, x: &str| match k {
        "ACC" => number(x, 1. / 51200., 100.),
        "SPEED" => number(x, 0., 30.),
        "CURRENT" => number(x, 0.001, if uint(axis, 1, 3) { 2. } else { 1.2 }),
        _ => uint(x, 0, 5000),
    };
    match v {
        [k, x] => keys.contains(k) && valid(k, x),
        args => args.len() == keys.len() && keys.iter().zip(args).all(|(k, x)| valid(k, x)),
    }
}

fn hand(field: &str) -> Result<(u8, Option<u8>, Option<u8>)> {
    let (k, v) = field
        .split_once(':')
        .map_or((field, None), |(k, v)| (k, Some(v)));
    if !matches!(k, "0" | "1" | "2")
        || v.is_some_and(|s| k == "2" || s.len() > 3 || !uint(s, 0, 100))
    {
        return Err("手爪动作或比例错误".into());
    }
    let amount = v.and_then(|s| s.parse().ok());
    Ok((
        k.parse().unwrap(),
        amount,
        amount.map(|v| if k == "0" { 100 - v } else { v }),
    ))
}
pub fn validate(command: &str) -> Result<String> {
    if command.len() > 127 || !command.bytes().all(|c| (32..=126).contains(&c)) {
        return Err("每次只能发送一条不超过 127 字符的 ASCII 命令".into());
    }
    let cmd = command.trim();
    if let Some(g) = cmd.strip_prefix('&') {
        let parts: Vec<_> = g.split(',').map(str::trim).collect();
        if parts.len() != 8
            || cmd.len() > 110
            || !number(parts[7], 0.01, 100.)
            || !parts
                .iter()
                .zip(LIMITS)
                .all(|(v, (l, h))| number(v, l.into(), h.into()))
            || parts
                .iter()
                .enumerate()
                .any(|(i, v)| i != 6 && v.contains(['e', 'E']))
        {
            return Err("示教组须包含六轴角度、手爪动作与有效速度".into());
        }
        hand(parts[6])?;
        return Ok(format!("&{}", parts.join(",")));
    }
    let t: Vec<_> = cmd.split_whitespace().collect();
    let valid = match t.as_slice() {
        [k] => DIRECT.contains(k) || READ.contains(k) || *k == "#REBOOT",
        ["#ONLINE", "all" | "ALL"] => return Ok("#ONLINE".into()),
        ["#ONLINE", n] => uint(n, 1, 7),
        ["#GETPID" | "#GETLIMIT" | "#OFFSET_J", n] => *n == "all" || uint(n, 1, 7),
        ["#GETPID", n, k] => uint(n, 1, 7) && PID.contains(k),
        ["#GETLIMIT", n, k] => uint(n, 1, 7) && BOUNDS.contains(k),
        ["#REBOOT", n] => uint(n, 0, 7),
        ["#CMDMODE", n] => uint(n, 1, 4),
        ["!HD_POS", n] => uint(n, 0, 100),
        ["!HD_I", n] => number(n, 0.01, 2.),
        ["!RGB_CUSTOM", r, g, b] => [r, g, b].iter().all(|x| uint(x, 0, 255)),
        ["!RGB_MODE", n] => uint(n, 0, 11),
        ["#SETPID" | "#SETLIMIT", axis, args @ ..] => parameter(t[0], axis, args),
        _ => false,
    };
    if !valid {
        return Err("不支持的设备命令，或参数数量、范围不正确".into());
    }
    Ok(t.join(" "))
}

fn tagged<'a>(text: &'a str, key: &str) -> Option<&'a str> {
    let mut matches = text
        .split_whitespace()
        .filter_map(|s| s.strip_prefix(key)?.strip_prefix(':'));
    let value = matches.next()?;
    (!value.is_empty() && matches.next().is_none()).then_some(value)
}
fn finite(s: &str) -> Result<f64> {
    s.parse::<f64>()
        .ok()
        .filter(|n| n.is_finite())
        .ok_or("设备数值无效".into())
}
fn feedback(s: &str) -> Result<(u8, Option<f64>)> {
    if s == "H:2" {
        return Ok((2, None));
    }
    let (kind, amount) = s
        .strip_prefix("H:")
        .and_then(|v| v.split_once(':'))
        .ok_or("手爪反馈格式错误")?;
    if !matches!(kind, "0" | "1")
        || !number(amount, 0., 100.)
        || !amount
            .split_once('.')
            .is_some_and(|(a, b)| a.len() <= 3 && uint(a, 0, 100) && b.len() == 2 && uint(b, 0, 99))
    {
        return Err("手爪反馈无效".into());
    }
    let v = finite(amount)?;
    Ok(if kind == "0" {
        (0, Some(((100. - v) * 100.).round() / 100.))
    } else {
        (1, Some(v))
    })
}
pub fn lines(reply: &Value) -> Vec<&str> {
    reply["lines"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(Value::as_str)
        .collect()
}

pub fn decode(position: &Value, status: &Value) -> Result<Value> {
    let rows = lines(status);
    let text = rows.join(" ");
    let tag = |k: &str| tagged(&text, k);
    if !text.starts_with("Status OK ")
        || rows.last() != Some(&"Status End")
        || tag("HAND_PAIR") != Some("2")
    {
        return Err("状态不完整或主控不支持手爪互补协议".into());
    }
    let state = tag("STATE")
        .filter(|v| {
            matches!(
                *v,
                "NORMAL" | "TEACHING" | "PAUSE_PENDING" | "PAUSED" | "EMERGENCY_STOP"
            )
        })
        .ok_or("主控状态缺失、重复或无效")?;
    let mode = tag("TEACH_MODE")
        .filter(|v| matches!(*v, "OFF" | "DRAG" | "EDIT"))
        .ok_or("示教模式缺失、重复或无效")?;
    let fault_code = tag("FAULT").ok_or("设备故障字段缺失或重复")?;
    let flag = |k: &str| match tag(k) {
        Some("1") => Ok(true),
        Some("0") => Ok(false),
        _ => Err("设备状态标志不完整"),
    };
    let queue = tag("QUEUE")
        .and_then(|s| s.parse::<u32>().ok())
        .ok_or("队列字段错误")?;
    let jpos = lines(position);
    let p: Vec<_> = jpos
        .first()
        .and_then(|s| s.strip_prefix("GetJPos OK "))
        .ok_or("关节位置缺失")?
        .split_whitespace()
        .collect();
    if p.len() < 7 {
        return Err("关节反馈数量不足".into());
    }
    let joints = p[..6]
        .iter()
        .map(|n| finite(n))
        .collect::<Result<Vec<_>>>()?;
    let mut nodes = Vec::new();
    for line in &rows {
        let Some((label, details)) = line.split_once("] ") else {
            continue;
        };
        let Some(id) = label
            .strip_prefix("J[")
            .or_else(|| label.strip_prefix("HD["))
            .and_then(|s| s.parse::<u8>().ok())
        else {
            continue;
        };
        let attr = |k: &str| {
            details
                .split_whitespace()
                .find_map(|s| s.strip_prefix(k)?.strip_prefix('='))
        };
        let age = attr("age")
            .and_then(|s| s.strip_suffix("ms")?.parse::<u32>().ok())
            .filter(|v| *v < u32::MAX);
        nodes.push(
            json!({"id":id,"online":details.starts_with("OL "),"age_ms":age,
            "angle_deg":attr("angle").and_then(|v|finite(v).ok()),
            "finished":attr("finished")==Some("1"),"stalled":attr("stalled")==Some("1")}),
        );
    }
    nodes.sort_by_key(|v| v["id"].as_u64());
    let hand = nodes.iter().find(|v| v["id"] == 7);
    let raw = hand.and_then(|v| v["angle_deg"].as_f64());
    let online = hand.is_some_and(|v| v["online"] == true);
    let calibrated = flag("HAND_CAL")?;
    let reference = flag("HAND_REF")?;
    let closed = finite(tag("CLOSED").ok_or("缺少手爪闭合位置")?)?;
    let opened = finite(tag("OPENED").ok_or("缺少手爪打开位置")?)?;
    let reason = if p[6] == "HAND_VALID:0" {
        tagged(jpos[0], "HAND_REASON").unwrap_or("invalid")
    } else {
        if p.len() != 7 {
            return Err("手爪反馈字段不完整".into());
        }
        tag("HAND_REASON").unwrap_or("none")
    };
    let percent = if !online
        || !calibrated
        || !reference
        || reason != "none"
        || text.contains("GRIP HAND_VALID:0")
        || p[6] == "HAND_VALID:0"
    {
        None
    } else if p[6] == "H:2" {
        raw.filter(|_| (opened - closed).abs() > 1.)
            .map(|v| ((v - closed) * 100. / (opened - closed)).clamp(0., 100.))
    } else {
        feedback(p[6])?.1
    };
    let fault = rows
        .iter()
        .find(|s| s.starts_with("FAULT:"))
        .copied()
        .unwrap_or("");
    let mut details = json!({});
    for token in fault.split_whitespace() {
        if let Some((key, v)) = token.split_once(':') {
            details[key.to_ascii_lowercase()] = json!(v);
        }
    }
    Ok(
        json!({"runtime":"serial","simulation":false,"connected":true,"port_open":true,"active_task_id":null,
        "joints_deg":joints,"enabled":flag("ENABLED")?,"homed":flag("HOMED")?,"active":flag("ACTIVE")?,
        "queue":queue,"state":state,"nodes":nodes,"fault":fault_code,
        "fault_raw":fault,"fault_detail":details,"firmware":tag("FW"),
        "teach_mode":mode,"teaching":state=="TEACHING",
        "teach_point_supported":true,"group8":tag("GROUP8")==Some("1"),
        "hand_reference":percent.is_some()&&reference,"hand_percent":percent,
        "hand_raw_deg":raw,"hand_online":online,"hand_calibrated":calibrated,"hand_feedback_reason":reason,
        "hand_closed_deg":closed,"hand_opened_deg":opened,"rgb_enabled":flag("RGB_ENABLED").ok(),
        "rgb_mode":tag("RGB_MODE").and_then(|s|s.parse::<u8>().ok())}),
    )
}

pub fn check_parameters(command: &str, reply: &Value) -> Result<()> {
    let t: Vec<_> = command.split_whitespace().collect();
    let pid = t[0] == "#GETPID";
    let rows = lines(reply);
    let invalid = || format!("参数回读不完整、重复或与请求不符：{}", rows.join("；"));
    let keys = if pid { PID } else { BOUNDS };
    let mut expected = HashSet::new();
    for axis in 1..=7 {
        if t.get(1)
            .and_then(|s| s.parse::<u8>().ok())
            .is_some_and(|n| n != axis)
        {
            continue;
        }
        for &key in keys {
            if t.len() < 3 || t[2] == key {
                expected.insert((axis, key));
            }
        }
    }
    let mut axis = 0;
    let mut headers = HashSet::new();
    if pid {
        if !rows
            .last()
            .is_some_and(|s| s.starts_with("GetPid OK STATE:"))
        {
            return Err(invalid());
        }
    } else if !rows
        .first()
        .is_some_and(|s| s.starts_with("GetLimit Begin STATE:"))
        || rows.last() != Some(&"GetLimit End")
    {
        return Err(invalid());
    }
    for line in &rows[usize::from(!pid)..rows.len() - 1] {
        let fields: Vec<_> = line.split_whitespace().collect();
        let key = match (pid, fields.as_slice()) {
            (true, [node, "OL:"]) => {
                axis = node
                    .strip_prefix('J')
                    .and_then(|s| s.parse::<u8>().ok())
                    .ok_or_else(invalid)?;
                if !headers.insert(axis) || !expected.iter().any(|(n, _)| *n == axis) {
                    return Err(invalid());
                }
                continue;
            }
            (true, [param]) => {
                let (k, x) = param.split_once(':').ok_or_else(invalid)?;
                x.parse::<i32>().map_err(|_| invalid())?;
                k
            }
            (false, ["LIMIT", node, param, applied]) => {
                axis = node
                    .strip_prefix("NODE:")
                    .and_then(|v| v.parse::<u8>().ok())
                    .ok_or_else(invalid)?;
                let (k, x) = param.split_once(':').ok_or_else(invalid)?;
                finite(x)?;
                finite(applied.strip_prefix("APPLIED:").ok_or_else(invalid)?)?;
                k
            }
            _ => return Err(invalid()),
        };
        if !expected.remove(&(axis, key)) {
            return Err(invalid());
        }
    }
    if !expected.is_empty() {
        return Err(invalid());
    }
    Ok(())
}

pub fn point(reply: &Value) -> Result<Value> {
    let rows = lines(reply);
    let line = rows
        .last()
        .and_then(|s| s.strip_prefix("TeachPoint OK "))
        .ok_or("缺少采点回读")?;
    let t: Vec<_> = line.split_whitespace().collect();
    let tag = |k: &str| tagged(line, k).ok_or("示教反馈字段缺失");
    if t.len() != 14 || tag("HAND_VALID")? != "1" || !matches!(tag("TEACH_MODE")?, "DRAG" | "EDIT")
    {
        return Err("示教反馈无效".into());
    }
    let joints = t[..6]
        .iter()
        .map(|s| finite(s))
        .collect::<Result<Vec<_>>>()?;
    let action = tag("ACTION")?;
    let (code, amount, target) = hand(action)?;
    let (actual, measured) = feedback(t[12])?;
    let open = finite(tag("HAND")?)?;
    let speed = finite(tag("SPEED")?)?;
    if !(0.0..=100.).contains(&open)
        || !(0.01..=100.).contains(&speed)
        || measured.is_some_and(|v| (v - open).abs() > 0.011)
        || target.is_some_and(|n| actual == 2 || (n as f64 - open).abs() > 2.)
        || (target.is_none() && actual != code && (code, actual) != (2, 0))
    {
        return Err("手爪或速度回读不一致".into());
    }
    let mut group = json!(joints);
    group.as_array_mut().unwrap().extend([
        if amount.is_some() {
            json!(action)
        } else {
            json!(code)
        },
        json!(speed),
    ]);
    let integer = |s: &str| s.parse::<u64>().map_err(|_| "采样时间或序号无效");
    Ok(
        json!({"joints_deg":joints,"group":group,"hand_action_code":code,"hand_amount":amount,
        "hand_state":actual,"speed":speed,"hand_percent":open,"hand_valid":true,
        "sample_seq":integer(tag("SEQ")?)?,"sample_ms":integer(tag("MS")?)?,"teach_mode":tag("TEACH_MODE")?,"simulation":false}),
    )
}

pub fn at(status: &Value, target: &[f64]) -> bool {
    target.len() == 6
        && status["joints_deg"].as_array().is_some_and(|v| {
            v.len() == 6
                && v.iter()
                    .zip(target)
                    .all(|(x, y)| x.as_f64().is_some_and(|a| (a - y).abs() <= 0.5))
        })
}
pub fn check_group(cmd: &str, reply: &Value, status: &Value) -> Result<()> {
    let parts: Vec<_> = cmd[1..].split(',').collect();
    let angles = parts[..6]
        .iter()
        .map(|v| finite(v))
        .collect::<Result<Vec<_>>>()?;
    let rows = lines(reply);
    let last = rows.last().ok_or("未返回示教组")?;
    if !last.starts_with("Move OK ")
        || tagged(last, "ACTION") != Some(parts[6])
        || tagged(last, "STATE") != status["state"].as_str()
        || !at(status, &angles)
    {
        return Err("示教组回读与目标不符".into());
    }
    let (code, _, target) = hand(parts[6])?;
    let (actual, measured) = feedback(last.split_whitespace().last().unwrap())?;
    if let Some(n) = target {
        if code != actual
            || [measured, status["hand_percent"].as_f64()]
                .iter()
                .any(|v| v.is_none_or(|p| (p - n as f64).abs() > 2.))
        {
            return Err("手爪开度回读失败".into());
        }
    } else if code != actual && (code, actual) != (2, 0) {
        return Err("手爪动作与请求不符".into());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn malformed_or_out_of_policy_is_refused() {
        for s in [
            "!START\n!HOME",
            "!HD_POS nan",
            "#REBOOT -1",
            "#GETLIMIT all SPEED",
            "#SETPID 5 KP 5001",
            "#SETLIMIT 4 CURRENT 1.3",
            "#SETLIMIT 1 CURRENT 2.1",
            "&0,0,90,0,0,0,2:1,3",
            "&0,0,90,0,0,0,2,0",
            "!TEACH_DRAG",
            "!TEACH_ON",
            "#ONLINE +1",
        ] {
            assert!(validate(s).is_err(), "{s}")
        }
        for s in [
            "#GETLPOS",
            "#SETPID 1 KP 400",
            "#SETLIMIT 3 1 30 2",
            "&0,0,90,0,0,0,1:50,10",
        ] {
            assert!(validate(s).is_ok(), "{s}")
        }
    }
    #[test]
    fn partial_pid_is_not_a_success() {
        let r = json!({"lines":["J7 OL:","KP:1","GetPid OK STATE:NORMAL"]});
        assert!(check_parameters("#GETPID 7", &r).is_err());
        assert!(check_parameters("#GETPID 7 KP", &r).is_ok());
        assert!(check_parameters("#GETPID 6 KP", &r).is_err());
    }
    #[test]
    fn capture_preserves_hand_polarity() {
        let r = json!({"lines":["TeachPoint OK 0 0 90 0 0 0 HAND:25 HAND_VALID:1 SEQ:8 MS:21 TEACH_MODE:EDIT ACTION:0:75 H:0:75.00 SPEED:5"]});
        assert_eq!(point(&r).unwrap()["group"][6], "0:75");
    }
    #[test]
    fn status_rejects_ambiguous_control_flags_but_keeps_measured_joint_angles() {
        let mut status = json!({"lines":["Status OK STATE:NORMAL HAND_CAL:1 CLOSED:0.00 OPENED:-193.90",
            "FW:1.11.5 HAND_PAIR:2 TEACH_MODE:OFF HAND_REF:1","FAULT:none",
            "ENABLED:0 HOMED:0 ACTIVE:0 QUEUE:0","HD[7] OL age=2ms angle=-0.53","Status End"]});
        let pos = json!({"lines":["GetJPos OK -0.01 -74.75 180.20 0.00 0.01 0.01 H:0:99.72"]});
        assert_eq!(decode(&pos, &status).unwrap()["joints_deg"][2], 180.20);
        for extra in [
            "STATE:EMERGENCY_STOP",
            "TEACH_MODE:DRAG",
            "ENABLED:1",
            "ACTIVE:1",
            "HOMED:1",
            "QUEUE:1",
            "FAULT:stalled",
            "HAND_REF:0",
        ] {
            status["lines"][3] = json!(format!("ENABLED:0 HOMED:0 ACTIVE:0 QUEUE:0 {extra}"));
            assert!(decode(&pos, &status).is_err(), "{extra}");
        }
        status["lines"][3] = json!("ENABLED:0 HOMED:0 ACTIVE:0 QUEUE:0");
        status["lines"][1] = json!("FW:1.11.5 HAND_PAIR:2 HAND_REF:1");
        assert!(decode(&pos, &status).is_err());
    }
    #[test]
    fn loss_of_hand_reference_cannot_return_a_position() {
        let status = json!({"lines":["Status OK STATE:NORMAL HAND_CAL:1 CLOSED:0 OPENED:-200",
            "FW:1.11.5 HAND_PAIR:2 TEACH_MODE:OFF HAND_REF:1","FAULT:none",
            "ENABLED:0 HOMED:0 ACTIVE:0 QUEUE:0","HD[7] OL age=2ms angle=-50","Status End"]});
        let pos = json!({"lines":["GetJPos OK 0 -75 180 0 0 0 HAND_VALID:0 HAND_REASON:reference_required J7_RAW:-50"]});
        let s = decode(&pos, &status).unwrap();
        assert!(s["hand_percent"].is_null());
        assert_eq!(s["hand_reference"], false);
        assert_eq!(s["hand_feedback_reason"], "reference_required");
    }
}
