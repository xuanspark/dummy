//! 普通版上位机：仅显式连接时打开用户选择的 REF 串口。
#![recursion_limit = "256"]
mod device;
mod protocol;
mod runtime;
mod store;
mod transport;
use axum::{
    extract::{
        ws::{Message, WebSocketUpgrade},
        Path, Query, State,
    },
    http::StatusCode,
    response::IntoResponse,
    routing::{get, post},
    Json, Router,
};
use runtime::Runtime;
use serde_json::{json, Value};
use serialport::SerialPortType;
use std::{collections::HashMap, path::PathBuf, sync::Arc};

const LIMITS: [(i32, i32); 6] = [
    (-170, 170),
    (-75, 90),
    (35, 180),
    (-180, 180),
    (-100, 100),
    (-180, 180),
];

fn offline() -> Value {
    json!({"simulation":false,"runtime":"serial","connected":false,"port_open":false,
           "enabled":false,"active":false,"active_task_id":null,"queue":null,"homed":false,
           "teaching":false,"teach_mode":"OFF","nodes":[],"hand_percent":null,"state":"OFFLINE",
           "fault":"unknown","joints_deg":[0,0,90,0,0,0],"requires_review":false})
}

fn ports() -> Result<Value, String> {
    let mut entries = Vec::new();
    let mut hidden = 0;
    for port in serialport::available_ports().map_err(|e| format!("读取串口失败：{e}"))? {
        if let SerialPortType::UsbPort(usb) = port.port_type {
            if (usb.vid, usb.pid) == (0x1209, 0x0D32) {
                entries.push(json!({"device":port.port_name,"description":usb.product,
                    "vid":usb.vid,"pid":usb.pid,"serial_number":usb.serial_number,
                    "manufacturer":usb.manufacturer,"product":usb.product,
                    "available":true,"identified":true,"configured":false}));
                continue;
            }
        }
        hidden += 1;
    }
    Ok(json!({"ports":entries,"hidden_count":hidden,"configured_ports":[]}))
}

type App = Arc<Runtime>;
type Reply = (StatusCode, Json<Value>);

fn respond(code: StatusCode, v: Result<Value, String>) -> Reply {
    match v {
        Ok(data) => (code, Json(data)),
        Err(msg) => {
            let code = match msg.as_str() {
                "任务不存在" | "程序不存在" => StatusCode::NOT_FOUND,
                "请先连接机械臂" => StatusCode::SERVICE_UNAVAILABLE,
                _ => StatusCode::UNPROCESSABLE_ENTITY,
            };
            (code, Json(json!({"detail":msg})))
        }
    }
}
async fn work(
    code: StatusCode,
    f: impl FnOnce() -> Result<Value, String> + Send + 'static,
) -> Reply {
    respond(
        code,
        tokio::task::spawn_blocking(f)
            .await
            .unwrap_or_else(|e| Err(format!("后台操作中断：{e}"))),
    )
}
async fn save(app: App, id: Option<i64>, body: Value) -> Reply {
    work(
        if id.is_some() {
            StatusCode::OK
        } else {
            StatusCode::CREATED
        },
        move || {
            app.db.save(
                id,
                serde_json::from_value(body).map_err(|_| "程序或点位字段无效")?,
            )
        },
    )
    .await
}
async fn ws(ws: WebSocketUpgrade, State(app): State<App>) -> impl IntoResponse {
    ws.on_upgrade(move|mut socket| async move{
        let mut ticker=tokio::time::interval(std::time::Duration::from_millis(200));
        ticker.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
        let mut cursor=0;
        let mut session=Value::Null;
        loop{
            tokio::select!{
                frame=socket.recv()=>if matches!(frame,None|Some(Err(_))|Some(Ok(Message::Close(_)))){break},
                _=ticker.tick()=>{
                    let status=app.status();
                    if session!=status["log_session_id"]{
                        session=status["log_session_id"].clone();
                        cursor=0;
                    }
                    let logs=app.logs(cursor);
                    cursor=logs["cursor"].as_u64().unwrap_or_default();
                    let task=status["active_task_id"].as_str().and_then(|id|app.db.task(id,false).ok());
                    let data=json!({"type":"status","robot":status,"task":task,"logs":logs});
                    if socket.send(Message::Text(data.to_string().into())).await.is_err(){break}
                }
            }
        }
    })
}
pub fn router() -> Router {
    let folder = std::env::var_os("T3_DATA_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("data"));
    let app = Runtime::new(folder).expect("无法打开普通版工作目录");
    Router::new()
        .route("/api/health", get(|| async {
            Json(json!({"ok":true,"version":env!("CARGO_PKG_VERSION"),"runtime":"serial"}))
        }))
        .route("/api/settings/limits", get(|| async {
            Json(json!({"unit":"degree","source":"software","joints":LIMITS}))
        }))
        .route("/ws/status",get(ws))
        .route("/api/status",get(|State(a): State<App>|async move{Json(a.status())}))
        .route("/api/device/commands",get(||async{Json(protocol::catalog())}))
        .route("/api/device/ports",get(||async{work(StatusCode::OK,ports).await}))
        .route("/api/device/logs",get(|State(a): State<App>,Query(q):Query<HashMap<String,u64>>|async move{
            Json(a.logs(q.get("after").copied().unwrap_or(0)))
        }))
        .route("/api/device/connect",post(|State(a):State<App>,Json(body):Json<Value>|async move{
            work(StatusCode::OK,move||a.connect(body)).await
        }))
        .route("/api/device/disconnect",post(|State(a):State<App>|async move{
            work(StatusCode::OK,move||a.disconnect()).await
        }))
        .route("/api/device/command",post(|State(a):State<App>,Json(body):Json<Value>|async move{
            work(StatusCode::OK,move||a.command(body)).await
        }))
        .route("/api/teach/mode",post(|State(a):State<App>,Json(body):Json<Value>|async move{
            work(StatusCode::OK,move||a.teach("mode",body)).await
        }))
        .route("/api/teach/prepare",post(|State(a):State<App>|async move{
            work(StatusCode::OK,move||a.teach("prepare",Value::Null)).await
        }))
        .route("/api/teach/point",get(|State(a):State<App>|async move{
            work(StatusCode::OK,move||a.teach("point",Value::Null)).await
        }))
        .route("/api/teach/origin",post(|State(a):State<App>|async move{
            work(StatusCode::OK,move||a.teach("origin",Value::Null)).await
        }))
        .route("/api/settings",get(|State(a):State<App>|async move{
            work(StatusCode::OK,move||a.db.settings(None)).await
        }).put(|State(a):State<App>,Json(body):Json<Value>|async move{
            work(StatusCode::OK,move||a.db.settings(Some(body))).await
        }))
        .route("/api/programs",get(|State(a):State<App>|async move{
            work(StatusCode::OK,move||a.db.programs()).await
        }).post(|State(a):State<App>,Json(body):Json<Value>|async move{save(a,None,body).await}))
        .route("/api/programs/{id}",get(|State(a):State<App>,Path(id):Path<i64>|async move{
            work(StatusCode::OK,move||a.db.program(id)).await
        }).put(|State(a):State<App>,Path(id):Path<i64>,Json(body):Json<Value>|async move{
            save(a,Some(id),body).await
        }).delete(|State(a):State<App>,Path(id):Path<i64>|async move{
            work(StatusCode::OK,move||a.remove(id)).await
        }))
        .route("/api/programs/{id}/record",post(|State(a):State<App>,Path(id):Path<i64>,Query(q):Query<HashMap<String,bool>>|async move{
            work(StatusCode::OK,move||a.record(id,q.get("include_hand").copied().unwrap_or(true))).await
        }))
        .route("/api/programs/{id}/run",post(|State(a):State<App>,Path(id):Path<i64>,Json(body):Json<Value>|async move{
            work(StatusCode::ACCEPTED,move||a.submit(Some(id),body)).await
        }))
        .route("/api/motion",post(|State(a):State<App>,Json(body):Json<Value>|async move{
            work(StatusCode::ACCEPTED,move||a.submit(None,body)).await
        }))
        .route("/api/tasks",get(|State(a):State<App>|async move{
            work(StatusCode::OK,move||a.db.tasks()).await
        }))
        .route("/api/tasks/{id}",get(|State(a):State<App>,Path(id):Path<String>|async move{
            work(StatusCode::OK,move||a.db.task(&id,true)).await
        }))
        .route("/api/tasks/{id}/control",post(|State(a):State<App>,Path(id):Path<String>,Json(body):Json<Value>|async move{
            work(StatusCode::OK,move||a.control(&id,body["command"].as_str().unwrap_or(""))).await
        }))
        .with_state(app)
}
