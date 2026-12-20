use crate::{
    invalid,
    model::{self, parse, Command, Point, Program, Run},
    store::terminal,
    unavailable, Output, Result, Shared,
};
use axum::{
    extract::{
        ws::{Message, WebSocket, WebSocketUpgrade},
        Path, Query, State,
    },
    http::StatusCode,
    response::Response,
    Json,
};
use serde::Deserialize;
use serde_json::{json, Value};
use std::time::Duration;
use tokio::time::{sleep, timeout};
use uuid::Uuid;

pub async fn health(State(app): State<Shared>) -> Json<Value> {
    let status = app.ros.status().await;
    Json(
        json!({"ok":true,"version":env!("CARGO_PKG_VERSION"),"runtime":"ros2_rust",
        "bridge_online":status["bridge_online"],"simulation":status["simulation"]}),
    )
}

pub async fn status(State(app): State<Shared>) -> Json<Value> {
    Json(app.ros.status().await)
}
pub async fn commands() -> Json<Value> {
    Json(model::catalog())
}
pub async fn limits() -> Json<Value> {
    Json(json!({"source":"software","unit":"degree","joints":model::LIMITS}))
}
pub async fn settings(State(app): State<Shared>) -> Output {
    Ok(Json(app.store.settings(None)?))
}
pub async fn update_settings(State(app): State<Shared>, Json(v): Json<Value>) -> Output {
    Ok(Json(app.store.settings(Some(v))?))
}

pub async fn programs(State(app): State<Shared>) -> Output {
    Ok(Json(app.store.list()?))
}
pub async fn program(State(app): State<Shared>, Path(id): Path<i64>) -> Output {
    Ok(Json(app.store.program(id)?))
}
pub async fn create(
    State(app): State<Shared>,
    Json(body): Json<Value>,
) -> Result<(StatusCode, Json<Value>)> {
    Ok((
        StatusCode::CREATED,
        Json(app.store.save(None, parse(body)?)?),
    ))
}
pub async fn update(
    State(app): State<Shared>,
    Path(id): Path<i64>,
    Json(body): Json<Value>,
) -> Output {
    Ok(Json(app.store.save(Some(id), parse(body)?)?))
}

pub async fn remove(State(app): State<Shared>, Path(id): Path<i64>) -> Output {
    let state = app.ros.status().await;
    if !state["active_task_id"].is_null()
        || state["active"] == true
        || state["queue"].as_u64().unwrap_or(0) > 0
    {
        return Err(invalid("执行任务或队列未清空时不能删除程序"));
    }
    Ok(Json(app.store.remove(id)?))
}

pub async fn ports(State(app): State<Shared>) -> Output {
    Ok(Json(app.ros.rpc("ports", json!({})).await?))
}

#[derive(Deserialize, Default)]
pub struct LogCursor {
    #[serde(default)]
    after: u64,
}

pub async fn logs(State(app): State<Shared>, Query(query): Query<LogCursor>) -> Output {
    Ok(Json(
        app.ros.rpc("logs", json!({"after":query.after})).await?,
    ))
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Port {
    port: String,
    baudrate: Option<u32>,
}

pub async fn connect(State(app): State<Shared>, Json(v): Json<Value>) -> Output {
    let port: Port = parse(v)?;
    let baudrate = port.baudrate.unwrap_or(115200);
    if port.port.is_empty() || port.port.len() > 160 || baudrate == 0 {
        return Err(invalid("请先选择有效端口和波特率"));
    }
    Ok(Json(
        app.ros
            .rpc("connect", json!({"port":port.port,"baudrate":baudrate}))
            .await?,
    ))
}

pub async fn disconnect(State(app): State<Shared>) -> Output {
    Ok(Json(app.ros.rpc("disconnect", json!({})).await?))
}

pub async fn command(State(app): State<Shared>, Json(v): Json<Value>) -> Output {
    let mut command: Command = parse(v)?;
    command.check()?;
    if model::requires_hand(&command.command) {
        let status = app.ros.status().await;
        if status.get("hand_online").is_some_and(|v| v == false) {
            return Err(invalid("手爪节点离线，已禁用手爪功能"));
        }
    }
    Ok(Json(app.ros.rpc("command", json!(command)).await?))
}

pub async fn prepare(State(app): State<Shared>) -> Output {
    let state = app.ros.status().await;
    if !state["active_task_id"].is_null() || state["requires_review"] == true {
        return Err(invalid("请先结束任务并核对设备状态"));
    }
    Ok(Json(app.ros.rpc("teach_prepare", json!({})).await?))
}
pub async fn point(State(app): State<Shared>) -> Output {
    Ok(Json(app.ros.rpc("teach_point", json!({})).await?))
}
pub async fn origin(State(app): State<Shared>) -> Output {
    Ok(Json(app.ros.rpc("teach_origin", json!({})).await?))
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct TeachMode {
    enabled: bool,
    mode: Option<String>,
    #[serde(default)]
    supported_by_operator: bool,
}

pub async fn teach_mode(State(app): State<Shared>, Json(v): Json<Value>) -> Output {
    let mode: TeachMode = parse(v.clone())?;
    match (mode.enabled, mode.mode.as_deref()) {
        (true, Some("DRAG") | None) if !mode.supported_by_operator => {
            return Err(invalid("请先扶稳机械臂并确认，再进入拖动示教"))
        }
        (true, Some("DRAG" | "EDIT") | None) | (false, Some("OFF") | None) => {}
        _ => return Err(invalid("示教开关和模式不一致")),
    }
    Ok(Json(app.ros.rpc("teach_mode", v).await?))
}

#[derive(Deserialize)]
pub struct Record {
    include_hand: Option<bool>,
}

pub async fn record(
    State(app): State<Shared>,
    Path(id): Path<i64>,
    Query(query): Query<Record>,
) -> Output {
    let mut body = app.store.program(id)?;
    let include_hand = query.include_hand.unwrap_or(true);
    let sample = app.ros.rpc("teach_point", json!({})).await?;
    if sample["teach_mode"] != "DRAG" || (include_hand && sample["hand_valid"] != true) {
        return Err(invalid("请进入拖动示教并核对手爪反馈"));
    }
    let point = json!({"joints_deg":sample["joints_deg"],
        "hand_action":if include_hand {"percent"} else {"none"},
        "hand_percent":if include_hand {sample["hand_percent"].clone()} else {json!(0)}});
    let data = body
        .as_object_mut()
        .ok_or_else(|| unavailable("程序数据异常"))?;
    for key in ["id", "created_at", "updated_at"] {
        data.remove(key);
    }
    let revision = data
        .remove("revision")
        .ok_or_else(|| unavailable("程序版本缺失"))?;
    data.insert("expected_revision".into(), revision);
    let mut program: Program = parse(body)?;
    program.points.push(parse(point)?);
    Ok(Json(app.store.save(Some(id), program)?))
}

type Submitted = Result<(StatusCode, Json<Value>)>;

pub async fn run(
    State(app): State<Shared>,
    Path(id): Path<i64>,
    Json(v): Json<Value>,
) -> Submitted {
    let program = app.store.program(id)?;
    if program["points"].as_array().is_some_and(|points| {
        points.iter().any(|point| {
            point["hand_action"]
                .as_str()
                .is_some_and(|action| action != "none")
        })
    }) {
        let status = app.ros.status().await;
        if status.get("hand_online").is_some_and(|v| v == false) {
            return Err(invalid("手爪节点离线，已禁用手爪功能"));
        }
    }
    let mut options: Run = parse(v)?;
    options.check(&program)?;
    submit(app, json!({"program":program,"options":options})).await
}

pub async fn motion(State(app): State<Shared>, Json(v): Json<Value>) -> Submitted {
    let mut point: Point = parse(v)?;
    point.check()?;
    if point.hand_action != "none" {
        let status = app.ros.status().await;
        if status.get("hand_online").is_some_and(|v| v == false) {
            return Err(invalid("手爪节点离线，已禁用手爪功能"));
        }
    }
    let limit = app.store.settings(None)?["edit_speed_limit"]
        .as_f64()
        .ok_or_else(|| invalid("编辑限速无效"))?;
    point.speed = point.speed.min(limit);
    // ROS 动作的程序速度必须显式带上本次单点速度，否则调度器会回退为 5。
    let snapshot = json!({"program":{"name":"单点运动","points":[point]},
        "options":{"loops":1,"start_index":0,"speed_scale":1.0,"program_speed":point.speed}});
    submit(app, snapshot).await
}

async fn submit(app: Shared, snapshot: Value) -> Submitted {
    let state = app.ros.status().await;
    model::ready(&state)?;
    let id = Uuid::new_v4().simple().to_string();
    app.store.create_task(&id, &snapshot)?;
    let task_id = id.clone();
    // 页面切换或浏览器断开不能丢掉已提交的 ROS 动作结果。
    tokio::spawn(async move {
        let request = json!({"task_id":task_id,"snapshot":snapshot});
        match app.ros.rpc("submit", request).await {
            Ok(v) if v["task_id"] == task_id => {
                tokio::spawn(async move {
                    if let Err(e) = monitor(&app, &task_id).await {
                        let _ = app
                            .store
                            .event(&task_id, &json!({"state":"interrupted","message":e.1}));
                    }
                });
                Ok(())
            }
            result => {
                let err = result
                    .err()
                    .unwrap_or_else(|| unavailable("ROS 2 返回的任务编号不一致"));
                let state = if err.0.is_client_error() {
                    "failed"
                } else {
                    "interrupted"
                };
                app.store
                    .event(&task_id, &json!({"state":state,"message":err.1}))?;
                Err(err)
            }
        }
    })
    .await
    .map_err(|_| unavailable("ROS 2 任务状态待核对"))??;
    Ok((
        StatusCode::ACCEPTED,
        Json(json!({"task_id":id,"message":"任务已提交，请查询最终状态"})),
    ))
}

async fn monitor(app: &Shared, id: &str) -> Result<()> {
    let mut cursor = 0;
    loop {
        let update = app
            .ros
            .rpc("events", json!({"task_id":id,"after":cursor}))
            .await?;
        let events = update["events"]
            .as_array()
            .ok_or_else(|| unavailable("ROS 2 任务反馈格式错误"))?;
        for event in events {
            let seq = event["seq"]
                .as_u64()
                .ok_or_else(|| unavailable("ROS 2 任务反馈序号缺失"))?;
            if event["task_id"] != id || seq <= cursor || (cursor != 0 && seq != cursor + 1) {
                return Err(unavailable("ROS 2 任务反馈序列异常，请核对设备"));
            }
            app.store.event(id, event)?;
            cursor = seq;
            if terminal(&event["state"]) {
                return Ok(());
            }
        }
        if update["active"] != true {
            return Err(unavailable("ROS 2 动作结果丢失，请核对设备"));
        }
        sleep(Duration::from_millis(100)).await;
    }
}

pub async fn tasks(State(app): State<Shared>) -> Output {
    Ok(Json(app.store.tasks()?))
}
pub async fn task(State(app): State<Shared>, Path(id): Path<String>) -> Output {
    Ok(Json(app.store.task(&id, true)?))
}

pub async fn control(
    State(app): State<Shared>,
    Path(id): Path<String>,
    Json(body): Json<Value>,
) -> Output {
    if !matches!(
        body["command"].as_str(),
        Some("pause" | "resume" | "stop" | "cancel")
    ) {
        return Err(invalid("仅支持暂停、继续、停止或取消任务"));
    }
    Ok(Json(
        app.ros
            .rpc("control", json!({"command":body["command"],"task_id":id}))
            .await?,
    ))
}

pub async fn ws(ws: WebSocketUpgrade, State(app): State<Shared>) -> Response {
    ws.on_upgrade(move |socket| stream(socket, app))
}

async fn stream(mut socket: WebSocket, app: Shared) {
    let mut session = Value::Null;
    let mut cursor = 0;
    loop {
        let robot = app.ros.status().await;
        if session != robot["log_session_id"] {
            session = robot["log_session_id"].clone();
            cursor = 0;
        }
        let task = robot["active_task_id"]
            .as_str()
            .and_then(|id| app.store.task(id, false).ok());
        let mut packet = json!({"type":"status","robot":robot,"task":task});
        if robot["simulation"] != true && (robot["connected"] == true || robot["port_open"] == true)
        {
            let logs = app.ros.rpc("logs", json!({"after":cursor}));
            if let Ok(Ok(batch)) = timeout(Duration::from_millis(120), logs).await {
                if batch["session_id"] == session {
                    cursor = batch["cursor"].as_u64().unwrap_or(cursor);
                    packet["logs"] = batch;
                }
            }
        }
        let send = socket.send(Message::Text(packet.to_string().into()));
        if !matches!(timeout(Duration::from_secs(2), send).await, Ok(Ok(()))) {
            break;
        }
        tokio::select! {
            _= sleep(Duration::from_millis(200))=>{},
            incoming=socket.recv()=>if !matches!(incoming,Some(Ok(Message::Ping(_)|Message::Pong(_)))) { break; }
        }
    }
}
