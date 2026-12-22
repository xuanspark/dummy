use serde::Serialize;
use std::collections::{BTreeMap, BTreeSet};

const LIMIT_FIELDS: [&str; 3] = ["ACC", "SPEED", "CURRENT"];
const PID_FIELDS: [&str; 4] = ["KP", "KI", "KD", "KV"];
const ACCELERATION_MIN: f64 = 1.0 / 51200.0;
const ACCELERATION_MAX: f64 = 1000.0;

#[derive(Debug, Clone, Serialize)]
pub struct NumericParameter {
    pub configured: f64,
    pub applied: f64,
    pub value: f64,
    #[serde(rename = "outOfRange")]
    pub out_of_range: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct PidParameter {
    pub value: i64,
    #[serde(rename = "outOfRange")]
    pub out_of_range: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct JointParameters {
    pub acceleration: NumericParameter,
    pub speed: NumericParameter,
    #[serde(rename = "currentLimit")]
    pub current_limit: NumericParameter,
    pub kp: PidParameter,
    pub ki: PidParameter,
    pub kd: PidParameter,
    pub kv: PidParameter,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ParameterSnapshot {
    pub source: &'static str,
    #[serde(rename = "sampledAt")]
    pub sampled_at: String,
    #[serde(rename = "sessionId")]
    pub session_id: String,
    pub port: String,
    pub baudrate: u32,
    pub joints: BTreeMap<String, JointParameters>,
    #[serde(rename = "rawLines")]
    pub raw_lines: Vec<String>,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone)]
struct LimitValue {
    configured: f64,
    applied: f64,
}

#[derive(Debug, Clone)]
struct ParsedLimits {
    values: BTreeMap<(u8, String), LimitValue>,
}

#[derive(Debug, Clone)]
struct ParsedPid {
    values: BTreeMap<(u8, String), i64>,
}

pub fn validate_read_command(command: &str) -> Result<&'static str, String> {
    match command.trim() {
        "#STATUS" => Ok("#STATUS"),
        "#GETLIMIT all" => Ok("#GETLIMIT all"),
        "#GETPID all" => Ok("#GETPID all"),
        _ => Err("后端只允许读取状态、运动限制和 PID 参数".into()),
    }
}

pub fn parse_status(lines: &[String]) -> Result<DeviceStatus, String> {
    if lines.len() < 2
        || !lines[0].starts_with("Status OK ")
        || lines.last().map(String::as_str) != Some("Status End")
    {
        return Err("设备状态回执缺少有效的起止行".into());
    }

    let text = lines.join(" ");
    let state = tagged(&text, "STATE").ok_or("设备状态缺少 STATE 字段")?;
    let fault = tagged(&text, "FAULT").ok_or("设备状态缺少 FAULT 字段")?;
    let enabled = parse_flag(&text, "ENABLED")?;
    let active = parse_flag(&text, "ACTIVE")?;
    let queue = tagged(&text, "QUEUE")
        .ok_or("设备状态缺少 QUEUE 字段")?
        .parse::<u32>()
        .map_err(|_| "设备队列字段无效")?;

    let mut nodes = BTreeSet::new();
    for line in lines {
        let fields: Vec<_> = line.split_whitespace().collect();
        if fields.len() < 2 {
            continue;
        }
        let node = fields[0]
            .strip_prefix("J[")
            .and_then(|value| value.strip_suffix(']'))
            .or_else(|| fields[0].strip_prefix('J'))
            .or_else(|| {
                fields[0]
                    .strip_prefix("HD[")
                    .and_then(|value| value.strip_suffix(']'))
            })
            .or_else(|| fields[0].strip_prefix("HD"));
        if let Some(node) = node {
            if fields[1].trim_end_matches(':') == "OL" {
                if let Ok(number) = node.parse::<u8>() {
                    if !nodes.insert(number) {
                        return Err(format!("设备状态重复报告 J{number} 节点"));
                    }
                }
            }
        }
    }
    if nodes != (1..=7).collect::<BTreeSet<_>>() {
        return Err("设备状态未完整报告七个在线节点".into());
    }

    Ok(DeviceStatus {
        connected: true,
        state,
        fault,
        enabled,
        active,
        queue,
        nodes_online: nodes.len() as u8,
    })
}

#[derive(Debug, Clone, Serialize)]
pub struct DeviceStatus {
    pub connected: bool,
    pub state: String,
    pub fault: String,
    pub enabled: bool,
    pub active: bool,
    pub queue: u32,
    #[serde(rename = "nodesOnline")]
    pub nodes_online: u8,
}

impl DeviceStatus {
    pub fn ensure_safe_for_read(&self) -> Result<(), String> {
        if self.state != "NORMAL"
            || self.fault != "none"
            || self.active
            || self.queue != 0
            || self.nodes_online != 7
        {
            return Err("设备当前存在故障、运行任务或队列，暂不读取参数".into());
        }
        Ok(())
    }
}

pub fn parse_parameters(
    limit_lines: &[String],
    pid_lines: &[String],
    sampled_at: String,
    session_id: String,
    port: String,
    baudrate: u32,
) -> Result<ParameterSnapshot, String> {
    let limits = parse_limits(limit_lines)?;
    let pid = parse_pid(pid_lines)?;
    let mut joints = BTreeMap::new();
    let mut warnings = Vec::new();

    for node in 1..=7u8 {
        let get_limit = |field: &str| {
            limits
                .values
                .get(&(node, field.to_string()))
                .ok_or_else(|| format!("J{node} 缺少 {field} 参数"))
        };
        let get_pid = |field: &str| {
            pid.values
                .get(&(node, field.to_string()))
                .copied()
                .ok_or_else(|| format!("J{node} 缺少 {field} 参数"))
        };

        let acceleration = numeric_parameter(get_limit("ACC")?, ACCELERATION_MIN, ACCELERATION_MAX);
        let speed = numeric_parameter(get_limit("SPEED")?, 0.0, 30.0);
        let current_max = if node <= 3 { 2.0 } else { 1.2 };
        let current_limit = numeric_parameter(get_limit("CURRENT")?, 0.001, current_max);
        let kp = pid_parameter(get_pid("KP")?);
        let ki = pid_parameter(get_pid("KI")?);
        let kd = pid_parameter(get_pid("KD")?);
        let kv = pid_parameter(get_pid("KV")?);
        let mut joint_warnings = Vec::new();

        for (field, out_of_range) in [
            ("ACC", acceleration.out_of_range),
            ("SPEED", speed.out_of_range),
            ("CURRENT", current_limit.out_of_range),
            ("KP", kp.out_of_range),
            ("KI", ki.out_of_range),
            ("KD", kd.out_of_range),
            ("KV", kv.out_of_range),
        ] {
            if out_of_range {
                let message = format!("J{node} {field} 超出当前协议边界，只能查看不能直接沿用");
                joint_warnings.push(message.clone());
                warnings.push(message);
            }
        }

        joints.insert(
            format!("J{node}"),
            JointParameters {
                acceleration,
                speed,
                current_limit,
                kp,
                ki,
                kd,
                kv,
                warnings: joint_warnings,
            },
        );
    }

    Ok(ParameterSnapshot {
        source: "hardware",
        sampled_at,
        session_id,
        port,
        baudrate,
        joints,
        raw_lines: limit_lines
            .iter()
            .chain(pid_lines.iter())
            .cloned()
            .collect(),
        warnings,
    })
}

fn parse_limits(lines: &[String]) -> Result<ParsedLimits, String> {
    if lines.len() < 3
        || !lines[0].starts_with("GetLimit Begin STATE:")
        || lines.last().map(String::as_str) != Some("GetLimit End")
    {
        return Err("运动限制回执缺少有效的起止行".into());
    }
    let mut values = BTreeMap::new();
    for line in &lines[1..lines.len() - 1] {
        let fields: Vec<_> = line.split_whitespace().collect();
        if fields.len() < 3 || fields[0] != "LIMIT" {
            return Err(format!("运动限制回执格式异常：{line}"));
        }
        let node = tagged(fields[1], "NODE")
            .ok_or_else(|| format!("运动限制节点字段异常：{line}"))?
            .parse::<u8>()
            .map_err(|_| format!("运动限制节点编号异常：{line}"))?;
        if !(1..=7).contains(&node) {
            return Err(format!("运动限制节点或字段异常：{line}"));
        }
        let mut index = 2;
        while index < fields.len() {
            let (field, raw_value) = fields[index]
                .split_once(':')
                .ok_or_else(|| format!("运动限制数值字段异常：{line}"))?;
            if !LIMIT_FIELDS.contains(&field) {
                return Err(format!("运动限制字段不受支持：{line}"));
            }

            let (configured_text, applied_text, consumed) =
                if let Some((configured, applied)) = raw_value.split_once('/') {
                    (configured, applied, 1)
                } else if fields
                    .get(index + 1)
                    .is_some_and(|value| value.starts_with("APPLIED:"))
                {
                    (
                        raw_value,
                        fields[index + 1].trim_start_matches("APPLIED:"),
                        2,
                    )
                } else {
                    return Err(format!("运动限制字段缺少生效值：{line}"));
                };
            let configured = finite_number(configured_text)
                .ok_or_else(|| format!("运动限制配置值无效：{line}"))?;
            let applied =
                finite_number(applied_text).ok_or_else(|| format!("运动限制生效值无效：{line}"))?;
            let key = (node, field.to_string());
            if values
                .insert(
                    key,
                    LimitValue {
                        configured,
                        applied,
                    },
                )
                .is_some()
            {
                return Err(format!("运动限制字段重复：{line}"));
            }
            index += consumed;
        }
    }
    let expected = (1..=7)
        .flat_map(|node| {
            LIMIT_FIELDS
                .into_iter()
                .map(move |field| (node, field.to_string()))
        })
        .collect::<BTreeSet<_>>();
    if values.keys().cloned().collect::<BTreeSet<_>>() != expected {
        return Err("运动限制回执缺少节点或参数字段".into());
    }
    Ok(ParsedLimits { values })
}

fn parse_pid(lines: &[String]) -> Result<ParsedPid, String> {
    if lines.len() < 6
        || !lines
            .last()
            .is_some_and(|line| line.starts_with("GetPid OK STATE:"))
    {
        return Err("PID 回执缺少有效的终止行".into());
    }
    let mut values = BTreeMap::new();
    let mut node = None;
    for line in &lines[..lines.len() - 1] {
        let fields: Vec<_> = line.split_whitespace().collect();
        if fields.first().is_some_and(|value| value.starts_with('J')) {
            if fields.len() < 2 {
                return Err(format!("PID 节点头格式异常：{line}"));
            }
            let number = fields[0]
                .strip_prefix('J')
                .and_then(|value| value.parse::<u8>().ok())
                .ok_or_else(|| format!("PID 节点编号异常：{line}"))?;
            if !(1..=7).contains(&number) || fields[1].trim_end_matches(':') != "OL" {
                return Err(format!("PID 节点离线或格式异常：{line}"));
            }
            node = Some(number);
            for field in &fields[2..] {
                insert_pid_value(&mut values, number, field, line)?;
            }
            continue;
        }

        let node_number = node.ok_or_else(|| format!("PID 参数缺少节点头：{line}"))?;
        if fields.len() != 1 {
            return Err(format!("PID 参数格式异常：{line}"));
        }
        insert_pid_value(&mut values, node_number, fields[0], line)?;
    }
    let expected = (1..=7)
        .flat_map(|number| {
            PID_FIELDS
                .into_iter()
                .map(move |field| (number, field.to_string()))
        })
        .collect::<BTreeSet<_>>();
    if values.keys().cloned().collect::<BTreeSet<_>>() != expected {
        return Err("PID 回执缺少节点或参数字段".into());
    }
    Ok(ParsedPid { values })
}

fn insert_pid_value(
    values: &mut BTreeMap<(u8, String), i64>,
    node: u8,
    token: &str,
    line: &str,
) -> Result<(), String> {
    let (field, value) = token
        .split_once(':')
        .ok_or_else(|| format!("PID 参数格式异常：{line}"))?;
    if !PID_FIELDS.contains(&field) {
        return Err(format!("PID 字段不受支持：{line}"));
    }
    let value = value
        .parse::<i64>()
        .map_err(|_| format!("PID 数值无效：{line}"))?;
    if values.insert((node, field.to_string()), value).is_some() {
        return Err(format!("PID 字段重复：{line}"));
    }
    Ok(())
}

fn numeric_parameter(value: &LimitValue, minimum: f64, maximum: f64) -> NumericParameter {
    let out_of_range = !((minimum..=maximum).contains(&value.configured)
        && (minimum..=maximum).contains(&value.applied));
    NumericParameter {
        configured: value.configured,
        applied: value.applied,
        value: value.applied,
        out_of_range,
    }
}

fn pid_parameter(value: i64) -> PidParameter {
    PidParameter {
        value,
        out_of_range: !(0..=5000).contains(&value),
    }
}

fn finite_number(value: &str) -> Option<f64> {
    value
        .parse::<f64>()
        .ok()
        .filter(|number| number.is_finite())
}

fn parse_flag(text: &str, key: &str) -> Result<bool, String> {
    match tagged(text, key).as_deref() {
        Some("0") => Ok(false),
        Some("1") => Ok(true),
        _ => Err(format!("设备状态 {key} 字段无效")),
    }
}

fn tagged(text: &str, key: &str) -> Option<String> {
    text.split_whitespace()
        .find_map(|field| field.strip_prefix(&format!("{key}:")))
        .filter(|value| !value.is_empty())
        .map(str::to_string)
}

pub fn is_complete(command: &str, body: &str) -> bool {
    let body = body.trim();
    match command {
        "#STATUS" => body == "Status End",
        "#GETLIMIT all" => body == "GetLimit End",
        "#GETPID all" => body.starts_with("GetPid OK STATE:"),
        _ => false,
    }
}

pub fn parse_response_line(line: &str) -> Result<(u32, String), String> {
    let rest = line
        .trim_end_matches(['\r', '\n'])
        .strip_prefix("R:")
        .ok_or_else(|| format!("串口回执缺少事务号：{line}"))?;
    let (id, body) = rest
        .split_once(' ')
        .ok_or_else(|| format!("串口回执格式异常：{line}"))?;
    let id = id
        .parse::<u32>()
        .map_err(|_| format!("串口事务号无效：{line}"))?;
    if body.trim().is_empty() {
        return Err("串口回执内容为空".into());
    }
    Ok((id, body.trim().to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn limit_lines() -> Vec<String> {
        let mut lines = vec!["GetLimit Begin STATE:NORMAL".into()];
        for node in 1..=7 {
            lines.push(format!("LIMIT NODE:{node} ACC:100 APPLIED:95"));
            lines.push(format!("LIMIT NODE:{node} SPEED:30 APPLIED:25"));
            lines.push(format!("LIMIT NODE:{node} CURRENT:1 APPLIED:0.8"));
        }
        lines.push("GetLimit End".into());
        lines
    }

    fn pid_lines() -> Vec<String> {
        let mut lines = Vec::new();
        for node in 1..=7 {
            lines.push(format!("J{node} OL:"));
            lines.push("KP:200".into());
            lines.push("KI:300".into());
            lines.push("KD:250".into());
            lines.push("KV:80".into());
        }
        lines.push("GetPid OK STATE:NORMAL".into());
        lines
    }

    fn compact_limit_lines() -> Vec<String> {
        let mut lines = vec!["GetLimit Begin STATE:NORMAL".into()];
        for node in 1..=7 {
            lines.push(format!(
                "LIMIT NODE:{node} ACC:10.00/10.00 SPEED:30.00/0.01 CURRENT:2.00/2.00"
            ));
        }
        lines.push("GetLimit End".into());
        lines
    }

    fn compact_pid_lines() -> Vec<String> {
        let mut lines = Vec::new();
        for node in 1..=7 {
            lines.push(format!("J{node} OL KP:1200 KI:250 KD:300 KV:105"));
        }
        lines.push("GetPid OK STATE:NORMAL".into());
        lines
    }

    #[test]
    fn parses_complete_parameter_snapshot_and_prefers_applied_values() {
        let snapshot = parse_parameters(
            &limit_lines(),
            &pid_lines(),
            "2026-12-20T00:00:00Z".into(),
            "session".into(),
            "COM3".into(),
            115200,
        )
        .expect("snapshot should parse");
        assert_eq!(snapshot.joints["J1"].acceleration.value, 95.0);
        assert_eq!(snapshot.joints["J7"].kp.value, 200);
        assert!(snapshot.warnings.is_empty());
    }

    #[test]
    fn parses_compact_hardware_parameter_snapshot() {
        let snapshot = parse_parameters(
            &compact_limit_lines(),
            &compact_pid_lines(),
            "now".into(),
            "session".into(),
            "COM3".into(),
            115200,
        )
        .expect("compact hardware response should parse");
        assert_eq!(snapshot.joints["J1"].acceleration.configured, 10.0);
        assert_eq!(snapshot.joints["J1"].acceleration.value, 10.0);
        assert_eq!(snapshot.joints["J1"].speed.value, 0.01);
        assert_eq!(snapshot.joints["J7"].current_limit.applied, 2.0);
        assert_eq!(snapshot.joints["J1"].kp.value, 1200);
        assert_eq!(snapshot.joints["J7"].kv.value, 105);
        assert!(snapshot
            .warnings
            .iter()
            .any(|warning| warning.contains("J4 CURRENT")));
    }

    #[test]
    fn accepts_acceleration_upper_boundary() {
        let mut lines = limit_lines();
        lines[1] = "LIMIT NODE:1 ACC:1000 APPLIED:1000".into();
        let snapshot = parse_parameters(
            &lines,
            &pid_lines(),
            "now".into(),
            "session".into(),
            "COM3".into(),
            115200,
        )
        .expect("ACC upper boundary should parse");
        assert_eq!(snapshot.joints["J1"].acceleration.value, 1000.0);
        assert!(snapshot.joints["J1"].warnings.is_empty());
    }

    #[test]
    fn rejects_duplicate_limit_field() {
        let mut lines = limit_lines();
        lines.insert(2, "LIMIT NODE:1 ACC:90 APPLIED:90".into());
        assert!(parse_parameters(
            &lines,
            &pid_lines(),
            "now".into(),
            "session".into(),
            "COM3".into(),
            115200,
        )
        .is_err());
    }

    #[test]
    fn marks_out_of_range_pid_without_silent_clamping() {
        let mut lines = pid_lines();
        lines[1] = "KP:6000".into();
        let snapshot = parse_parameters(
            &limit_lines(),
            &lines,
            "now".into(),
            "session".into(),
            "COM3".into(),
            115200,
        )
        .expect("old PID should remain readable");
        assert_eq!(snapshot.joints["J1"].kp.value, 6000);
        assert!(snapshot.joints["J1"].kp.out_of_range);
        assert!(!snapshot.warnings.is_empty());
    }

    #[test]
    fn parses_transaction_response() {
        assert_eq!(
            parse_response_line("R:42 GetLimit End\r\n").unwrap(),
            (42, "GetLimit End".to_string())
        );
        assert!(is_complete("#GETLIMIT all", "GetLimit End   "));
        assert!(is_complete("#GETPID all", "GetPid OK STATE:NORMAL   "));
    }

    #[test]
    fn rejects_unknown_read_command() {
        assert!(validate_read_command("#SETLIMIT J1 ACC:10").is_err());
    }

    #[test]
    fn rejects_incomplete_limit_snapshot() {
        let mut lines = limit_lines();
        lines.retain(|line| !line.contains("NODE:7 CURRENT:"));
        assert!(parse_parameters(
            &lines,
            &pid_lines(),
            "now".into(),
            "session".into(),
            "COM3".into(),
            115200,
        )
        .is_err());
    }

    #[test]
    fn rejects_non_finite_limit_value() {
        let mut lines = limit_lines();
        lines[1] = "LIMIT NODE:1 ACC:NaN APPLIED:95".into();
        assert!(parse_parameters(
            &lines,
            &pid_lines(),
            "now".into(),
            "session".into(),
            "COM3".into(),
            115200,
        )
        .is_err());
    }

    #[test]
    fn applies_joint_specific_current_limits() {
        let mut lines = limit_lines();
        let index = lines
            .iter()
            .position(|line| line == "LIMIT NODE:7 CURRENT:1 APPLIED:0.8")
            .expect("J7 current line should exist");
        lines[index] = "LIMIT NODE:7 CURRENT:1.5 APPLIED:1.5".into();
        let snapshot = parse_parameters(
            &lines,
            &pid_lines(),
            "now".into(),
            "session".into(),
            "COM3".into(),
            115200,
        )
        .expect("current value should remain readable");
        assert!(snapshot.joints["J7"].current_limit.out_of_range);
        assert!(!snapshot.joints["J1"].current_limit.out_of_range);
    }

    #[test]
    fn rejects_duplicate_status_node() {
        let mut lines = vec!["Status OK STATE:NORMAL FAULT:none ENABLED:1 ACTIVE:0 QUEUE:0".into()];
        for node in 1..=7 {
            lines.push(format!("J{node} OL:"));
        }
        lines.push("J1 OL:".into());
        lines.push("Status End".into());
        assert!(parse_status(&lines).is_err());
    }

    #[test]
    fn accepts_complete_status_snapshot() {
        let mut lines = vec!["Status OK STATE:NORMAL FAULT:none ENABLED:1 ACTIVE:0 QUEUE:0".into()];
        for node in 1..=7 {
            lines.push(format!("J{node} OL:"));
        }
        lines.push("Status End".into());
        let status = parse_status(&lines).expect("complete status should parse");
        assert!(status.connected);
        assert_eq!(status.nodes_online, 7);
        assert!(status.ensure_safe_for_read().is_ok());
    }

    #[test]
    fn accepts_hand_node_status_snapshot() {
        let mut lines = vec!["Status OK STATE:NORMAL FAULT:none ENABLED:0 ACTIVE:0 QUEUE:0".into()];
        for node in 1..=6 {
            lines.push(format!("J[{node}] OL age=1ms"));
        }
        lines.push("HD[7] OL age=1ms".into());
        lines.push("Status End".into());
        let status = parse_status(&lines).expect("hand node status should parse");
        assert_eq!(status.nodes_online, 7);
        assert!(status.ensure_safe_for_read().is_ok());
    }

    #[test]
    fn rejects_incomplete_pid_snapshot() {
        let mut lines = pid_lines();
        lines.retain(|line| line != "KV:80");
        assert!(parse_parameters(
            &limit_lines(),
            &lines,
            "now".into(),
            "session".into(),
            "COM3".into(),
            115200,
        )
        .is_err());
    }

    #[test]
    fn accepts_pid_node_header_with_multiple_spaces() {
        let mut lines = pid_lines();
        lines[0] = "J1  OL:".into();
        let snapshot = parse_parameters(
            &limit_lines(),
            &lines,
            "now".into(),
            "session".into(),
            "COM3".into(),
            115200,
        )
        .expect("PID node header with multiple spaces should parse");
        assert_eq!(snapshot.joints["J1"].kp.value, 200);
    }

    #[test]
    fn rejects_unsafe_status() {
        let status = DeviceStatus {
            connected: true,
            state: "NORMAL".into(),
            fault: "none".into(),
            enabled: true,
            active: true,
            queue: 0,
            nodes_online: 7,
        };
        assert!(status.ensure_safe_for_read().is_err());
    }

    #[test]
    fn rejects_invalid_transaction_response() {
        assert!(parse_response_line("R:42   \r\n").is_err());
        assert!(parse_response_line("R:x Status End").is_err());
        assert!(parse_response_line("X:42 Status End").is_err());
    }
}
