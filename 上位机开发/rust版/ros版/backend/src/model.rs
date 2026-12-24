use crate::{invalid, Result};
use serde::{de::DeserializeOwned, Deserialize, Serialize};
use serde_json::{json, Value};

pub const LIMITS: [[f64; 2]; 6] = [
    [-170., 170.],
    [-75., 90.],
    [35., 180.],
    [-180., 180.],
    [-100., 100.],
    [-180., 180.],
];

pub fn parse<T: DeserializeOwned>(input: Value) -> Result<T> {
    serde_json::from_value(input).map_err(|_| invalid("请求字段缺失、类型错误或含有未支持的参数"))
}

fn five() -> f64 {
    5.0
}
fn zero() -> f64 {
    0.0
}
fn one() -> u32 {
    1
}
fn scale() -> f64 {
    1.0
}
fn none() -> String {
    "none".to_string()
}
fn manual() -> String {
    "manual".to_string()
}

#[derive(Serialize, Deserialize, Debug)]
#[serde(deny_unknown_fields)]
pub struct Point {
    pub joints_deg: [f64; 6],
    #[serde(default = "none")]
    pub hand_action: String,
    #[serde(default)]
    pub hand_percent: f64,
    #[serde(default = "five")]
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
    pub fn check(&self) -> Result<()> {
        for (i, (v, [min, max])) in self.joints_deg.iter().zip(LIMITS).enumerate() {
            if !(min..=max).contains(v) {
                return Err(invalid(format!("J{} 需要在 {min}～{max}° 之间", i + 1)));
            }
        }
        if !matches!(
            self.hand_action.as_str(),
            "none" | "open" | "close" | "percent"
        ) || !(0.0..=100.0).contains(&self.hand_percent)
        {
            return Err(invalid("手爪动作或百分比无效"));
        }
        if !(0.01..=100.0).contains(&self.speed)
            || self.dwell_ms > 3600000
            || !matches!(self.kind.as_str(), "manual" | "edit")
            || self.note.chars().count() > 1000
        {
            return Err(invalid("点位速度、停留、类型或备注超出限制"));
        }
        Ok(())
    }
}

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Program {
    pub name: String,
    #[serde(default)]
    pub note: String,
    #[serde(default = "zero")]
    pub program_speed: f64,
    #[serde(default)]
    pub points: Vec<Point>,
    #[serde(default, skip_serializing)]
    pub expected_revision: Option<i64>,
}

impl Program {
    pub fn check(&mut self) -> Result<()> {
        self.name = self.name.trim().to_string();
        if self.name.is_empty()
            || self.name.chars().count() > 100
            || self.note.chars().count() > 2000
            || self.points.len() > 1000
            || !(0.0..=100.0).contains(&self.program_speed)
        {
            return Err(invalid("程序名称、备注、点位数量或程序速度不符合要求"));
        }
        self.points.iter().try_for_each(Point::check)
    }
}

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Run {
    #[serde(default = "one")]
    pub loops: u32,
    #[serde(default = "scale")]
    pub speed_scale: f64,
    #[serde(default)]
    pub start_index: usize,
    #[serde(default)]
    pub program_speed: Option<f64>,
}

impl Run {
    pub fn check(&mut self, program: &Value) -> Result<()> {
        let count = program["points"].as_array().map_or(0, Vec::len);
        self.program_speed = self.program_speed.or(program["program_speed"].as_f64());
        let speed = self.program_speed.unwrap_or(0.0);
        if self.start_index >= count
            || !(1..=999).contains(&self.loops)
            || !(0.1..=3.).contains(&self.speed_scale)
            || !(0.0..=100.).contains(&speed)
            || (speed > 0.0 && !(0.01..=100.).contains(&(speed * self.speed_scale)))
        {
            return Err(invalid("起始点、循环数或有效程序速度超出限制"));
        }
        Ok(())
    }
}

pub fn ready(s: &Value) -> Result<()> {
    if s["connected"] != true
        || s["enabled"] != true
        || s["teaching"] != false
        || s["active"] != false
        || !s["active_task_id"].is_null()
        || s["requires_review"] != false
    {
        return Err(invalid(
            "请先连接并使能设备、退出示教，确认空闲且结果已核对",
        ));
    }
    if s["simulation"] == true {
        return Ok(());
    }
    let fresh = s["nodes"].as_array().is_some_and(|nodes| {
        (1..=6).all(|id| {
            nodes.iter().find(|n| n["id"] == id).is_some_and(|n| {
                n["online"] == true && n["age_ms"].as_u64().is_some_and(|v| v <= 250)
            })
        })
    });
    if s["queue"] != 0 || s["fault"] != "none" || s["state"] != "NORMAL" || !fresh {
        return Err(invalid("队列、故障、节点在线状态或反馈时间未满足运动条件"));
    }
    Ok(())
}

pub fn settings(values: &Value) -> Result<()> {
    let map = values.as_object().ok_or_else(|| invalid("设置格式错误"))?;
    for (key, v) in map {
        let valid = match key.as_str() {
            "record_interval_ms" => v.as_u64().is_some_and(|n| (50..=10000).contains(&n)),
            "still_threshold_deg" => v.as_f64().is_some_and(|n| (0.01..=10.).contains(&n)),
            "edit_speed_limit" => v.as_f64().is_some_and(|n| (0.1..=100.).contains(&n)),
            _ => false,
        };
        if !valid {
            return Err(invalid("设置项未知或数值超出范围"));
        }
    }
    Ok(())
}

const QUERIES: &[&str] = &[
    "#STATUS",
    "#TEACH_POINT",
    "#GETJPOS",
    "#GETLPOS",
    "#GETSPEED",
    "#GETCMDMODE",
    "#ONLINE",
    "#GETLIMIT",
    "#GETPID",
];
const SIMPLE: &[&str] = &[
    "!HOME",
    "!RESET",
    "!CLOSE",
    "!DISABLE",
    "!STOP",
    "!PAUSE",
    "!RESUME",
    "!TEACH_EDIT",
    "!TEACH_OFF",
    "!HD_O",
    "!HD_C",
    "!HD_EN",
    "!HD_DIS",
    "!RGB_ON",
    "!RGB_OFF",
    "!HD_ZERO",
    "!CALIBRATION",
];
const PARAMETERS: &[(&str, &str, &str)] = &[
    (
        "&",
        "&0.00,0.00,90.00,0.00,0.00,0.00,1:50,10.00",
        "六轴关节角、手爪和速度",
    ),
    ("!START", "!START", "启动并建立手爪参考"),
    ("!HD_POS", "!HD_POS 50", "手爪开度 0～100%"),
    ("!HD_I", "!HD_I 0.5", "手爪电流，单位 A"),
    ("!RGB_MODE", "!RGB_MODE 1", "灯效模式 0～11"),
    ("!RGB_CUSTOM", "!RGB_CUSTOM 100 130 255", "自定义灯光颜色"),
    ("#CMDMODE", "#CMDMODE 1", "命令模式 1～4"),
    ("#SETLIMIT", "#SETLIMIT 1 SPEED 5", "写入运动限制"),
    ("#SETPID", "#SETPID 1 KP 30", "写入节点控制参数"),
    ("#OFFSET_J", "#OFFSET_J 1", "写入节点零偏"),
    ("#REBOOT", "#REBOOT 1", "重启指定节点"),
];

pub fn catalog() -> Value {
    let mut rows = Vec::new();
    for &name in QUERIES.iter().chain(SIMPLE) {
        let readonly = QUERIES.contains(&name);
        let description = if readonly {
            "只读设备查询"
        } else {
            "设备控制指令，执行前请核对现场"
        };
        rows.push(
            json!({"name":name,"example":name,"description":description,"readonly":readonly}),
        );
    }
    for &(name, example, description) in PARAMETERS {
        rows.push(
            json!({"name":name,"example":example,"description":description,"readonly":false}),
        );
    }
    rows.sort_by(|a, b| a["name"].as_str().cmp(&b["name"].as_str()));
    json!({"commands":rows})
}

#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Command {
    pub command: String,
    #[serde(default)]
    pub confirmed: bool,
}

impl Command {
    pub fn check(&mut self) -> Result<()> {
        if self.command.len() > 127 || self.command.bytes().any(|b| !(32..=126).contains(&b)) {
            return Err(invalid("请一次只发送一行有效指令"));
        }
        self.command = self.command.trim().into();
        let mut words = self.command.split_whitespace();
        let name = words.next().unwrap_or("");
        let arguments = words.collect::<Vec<_>>();
        if matches!(name, "!TEACH_ON" | "!TEACH_DRAG") {
            return Err(invalid("请从示教页面确认扶稳后进入拖动示教"));
        }
        let query = QUERIES.contains(&name);
        if !query
            && !SIMPLE.contains(&name)
            && !name.starts_with('&')
            && !name.starts_with('@')
            && !PARAMETERS.iter().any(|t| t.0 == name)
        {
            return Err(invalid("该指令未开放"));
        }
        if !query && !self.confirmed {
            return Err(invalid("请先确认现场条件"));
        }
        // ROS 驱动会在写入前再次校验设备就绪状态和范围。
        if !valid_arguments(name, &arguments, &self.command) {
            return Err(invalid("指令的参数数量、格式或范围不符合要求"));
        }
        Ok(())
    }
}

fn unsigned(token: &str, minimum: u32, maximum: u32) -> bool {
    token.bytes().all(|b| b.is_ascii_digit())
        && token
            .parse::<u32>()
            .is_ok_and(|v| (minimum..=maximum).contains(&v))
}

fn number(token: &str, minimum: f64, maximum: f64) -> bool {
    token
        .parse::<f64>()
        .is_ok_and(|v| (minimum..=maximum).contains(&v))
}

fn valid_arguments(name: &str, arguments: &[&str], full: &str) -> bool {
    const PID: &[&str] = &["KP", "KI", "KD", "KV"];
    const LIMIT: &[&str] = &["ACC", "SPEED", "CURRENT"];
    if let Some(group) = full.strip_prefix('&').or_else(|| full.strip_prefix('@')) {
        let parts = group.split(',').map(str::trim).collect::<Vec<_>>();
        let cartesian = full.starts_with('@');
        let valid_motion = if cartesian {
            parts.len() >= 6
                && parts[..6]
                    .iter()
                    .all(|v| number(v, -1_000_000., 1_000_000.))
        } else {
            parts.len() >= 6
                && parts[..6]
                    .iter()
                    .zip(LIMITS)
                    .all(|(v, [lo, hi])| number(v, lo, hi))
        };
        let valid_field_count = if cartesian {
            parts.len() == 7
        } else {
            parts.len() == 7 || parts.len() == 8
        };
        if !valid_field_count || !number(parts[parts.len() - 1], 0.01, 100.) || !valid_motion {
            return false;
        }
        if parts.len() == 7 {
            return true;
        }
        return matches!(parts[6], "0" | "1" | "2")
            || parts[6].split_once(':').is_some_and(|(kind, amount)| {
                matches!(kind, "0" | "1") && amount.len() <= 3 && unsigned(amount, 0, 100)
            });
    }
    match (name, arguments) {
        ("#GETPID" | "#GETLIMIT" | "#ONLINE", [node]) => {
            *node == "all" || (name == "#ONLINE" && *node == "ALL") || unsigned(node, 1, 7)
        }
        ("#GETPID", [node, key]) => unsigned(node, 1, 7) && PID.contains(key),
        ("#GETLIMIT", [node, key]) => unsigned(node, 1, 7) && LIMIT.contains(key),
        ("!HD_POS", [v]) => unsigned(v, 0, 100),
        ("!HD_I", [v]) => number(v, 0.01, 1.2),
        ("!RGB_MODE", [v]) => unsigned(v, 0, 11),
        ("!RGB_CUSTOM", [r, g, b]) => [r, g, b].iter().all(|v| unsigned(v, 0, 255)),
        ("#CMDMODE", [v]) => unsigned(v, 1, 4),
        ("#OFFSET_J", [node]) => *node == "all" || unsigned(node, 1, 7),
        ("#REBOOT", [node]) => unsigned(node, 0, 7),
        ("#SETLIMIT" | "#SETPID", [node, fields @ ..]) if unsigned(node, 1, 7) => {
            let keys = if name == "#SETPID" { PID } else { LIMIT };
            let valid = |field: &str, v: &str| match field {
                "ACC" => number(v, 1. / 51200., 1000.),
                "SPEED" => number(v, 0., 30.),
                "CURRENT" => number(v, 0.001, if unsigned(node, 1, 3) { 2. } else { 1.2 }),
                _ => unsigned(v, 0, 5000),
            };
            match fields {
                [key, value] => keys.contains(key) && valid(key, value),
                _ => {
                    keys.len() == fields.len() && keys.iter().zip(fields).all(|(k, v)| valid(k, v))
                }
            }
        }
        (_, []) => {
            QUERIES.contains(&name)
                || SIMPLE.contains(&name)
                || matches!(name, "!START" | "#REBOOT")
        }
        _ => false,
    }
}

pub fn requires_hand(command: &str) -> bool {
    if matches!(
        command.split_whitespace().next().unwrap_or(""),
        "!HD_O" | "!HD_C" | "!HD_EN" | "!HD_DIS" | "!HD_POS" | "!HD_ZERO" | "!HD_I"
    ) {
        return true;
    }
    command.starts_with('&') && command[1..].split(',').count() == 8
}
