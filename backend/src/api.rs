use crate::device::{list_usb_ports, DeviceSession, PortInfo, DEFAULT_BAUDRATE};
use crate::protocol::DeviceStatus;
use axum::{
    extract::State,
    http::{header, HeaderValue, Method, StatusCode},
    response::IntoResponse,
    routing::{get, post},
    Json, Router,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::sync::{Arc, Mutex};
use tower_http::cors::{AllowOrigin, CorsLayer};

pub struct AppState {
    pub session: Mutex<Option<Arc<DeviceSession>>>,
}

impl AppState {
    pub fn new() -> Self {
        Self {
            session: Mutex::new(None),
        }
    }
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
struct ConnectRequest {
    port: String,
    baudrate: Option<u32>,
}

#[derive(Debug, Serialize)]
struct PortsResponse {
    ports: Vec<PortInfo>,
    #[serde(rename = "defaultBaudrate")]
    default_baudrate: u32,
}

#[derive(Debug, Serialize)]
struct StatusResponse {
    connected: bool,
    port: Option<String>,
    baudrate: Option<u32>,
    #[serde(rename = "sessionId")]
    session_id: Option<String>,
    status: Option<DeviceStatus>,
    parameters: Option<Value>,
    #[serde(rename = "lastError")]
    last_error: Option<String>,
}

#[derive(Debug, Serialize)]
struct ErrorResponse {
    error: String,
    fallback: bool,
}

pub fn build_router(state: Arc<AppState>) -> Router {
    let cors = CorsLayer::new()
        .allow_origin(AllowOrigin::list([
            HeaderValue::from_static("http://127.0.0.1:5180"),
            HeaderValue::from_static("http://localhost:5180"),
        ]))
        .allow_methods([Method::GET, Method::POST])
        .allow_headers([header::ACCEPT, header::CONTENT_TYPE]);
    Router::new()
        .route("/api/health", get(health))
        .route("/api/device/ports", get(ports))
        .route("/api/device/connect", post(connect))
        .route("/api/device/disconnect", post(disconnect))
        .route("/api/device/status", get(status))
        .route("/api/device/parameters", get(parameters))
        .with_state(state)
        .layer(cors)
}

async fn health() -> Json<Value> {
    Json(json!({
        "ok": true,
        "service": "dummy-parameter-backend",
        "version": env!("CARGO_PKG_VERSION"),
        "readOnly": true,
    }))
}

async fn ports() -> Result<Json<PortsResponse>, ApiError> {
    Ok(Json(PortsResponse {
        ports: list_usb_ports().map_err(ApiError::bad_request)?,
        default_baudrate: DEFAULT_BAUDRATE,
    }))
}

async fn connect(
    State(state): State<Arc<AppState>>,
    Json(payload): Json<ConnectRequest>,
) -> Result<Json<Value>, ApiError> {
    {
        let guard = state
            .session
            .lock()
            .map_err(|_| ApiError::internal("连接状态锁已损坏"))?;
        if guard.is_some() {
            return Err(ApiError::conflict("当前已有串口连接，请先断开"));
        }
    }
    if payload.port.trim().is_empty() || payload.port.len() > 160 {
        return Err(ApiError::bad_request("串口名称无效"));
    }
    let baudrate = payload.baudrate.unwrap_or(DEFAULT_BAUDRATE);
    let session =
        tokio::task::spawn_blocking(move || DeviceSession::connect(payload.port, baudrate))
            .await
            .map_err(|error| ApiError::internal(format!("连接任务失败：{error}")))?
            .map_err(ApiError::bad_request)?;
    let session = Arc::new(session);
    let status = session
        .status()
        .ok_or_else(|| ApiError::bad_request("设备状态未建立"))?;
    let mut guard = state
        .session
        .lock()
        .map_err(|_| ApiError::internal("连接状态锁已损坏"))?;
    if guard.is_some() {
        return Err(ApiError::conflict("当前已有串口连接，请先断开"));
    }
    *guard = Some(session.clone());
    Ok(Json(json!({
        "ok": true,
        "status": status_payload(&session, Some(status), None),
        "message": "串口连接成功，已回读设备状态",
    })))
}

async fn disconnect(State(state): State<Arc<AppState>>) -> Result<Json<Value>, ApiError> {
    let mut guard = state
        .session
        .lock()
        .map_err(|_| ApiError::internal("连接状态锁已损坏"))?;
    let Some(session) = guard.as_ref() else {
        return Ok(Json(json!({"ok": true, "message": "当前没有实机连接"})));
    };
    if let Some(status) = session.status() {
        if status.active || status.queue != 0 || status.state == "TEACHING" {
            return Err(ApiError::conflict("设备仍在运行或示教，请先完成收尾再断开"));
        }
    }
    *guard = None;
    Ok(Json(json!({"ok": true, "message": "实机连接已断开"})))
}

async fn status(State(state): State<Arc<AppState>>) -> Result<Json<StatusResponse>, ApiError> {
    let session = state
        .session
        .lock()
        .map_err(|_| ApiError::internal("连接状态锁已损坏"))?
        .clone();
    Ok(Json(match session {
        Some(session) => status_payload(&session, session.status(), None),
        None => StatusResponse {
            connected: false,
            port: None,
            baudrate: None,
            session_id: None,
            status: None,
            parameters: None,
            last_error: None,
        },
    }))
}

async fn parameters(State(state): State<Arc<AppState>>) -> Result<Json<Value>, ApiError> {
    let session = state
        .session
        .lock()
        .map_err(|_| ApiError::internal("连接状态锁已损坏"))?
        .clone()
        .ok_or_else(|| ApiError::bad_request("请先连接实机"))?;
    let snapshot = tokio::task::spawn_blocking(move || session.read_parameters())
        .await
        .map_err(|error| ApiError::internal(format!("参数读取任务失败：{error}")))?
        .map_err(ApiError::bad_request)?;
    serde_json::to_value(snapshot)
        .map(Json)
        .map_err(|error| ApiError::internal(format!("参数结果序列化失败：{error}")))
}

fn status_payload(
    session: &DeviceSession,
    status: Option<DeviceStatus>,
    last_error: Option<String>,
) -> StatusResponse {
    StatusResponse {
        connected: status.as_ref().is_some_and(|value| value.connected),
        port: Some(session.port.clone()),
        baudrate: Some(session.baudrate),
        session_id: Some(session.session_id.clone()),
        status,
        parameters: session
            .parameters()
            .and_then(|value| serde_json::to_value(value).ok()),
        last_error,
    }
}

struct ApiError {
    status: StatusCode,
    message: String,
}

impl ApiError {
    fn bad_request(message: impl Into<String>) -> Self {
        Self {
            status: StatusCode::BAD_REQUEST,
            message: message.into(),
        }
    }
    fn conflict(message: impl Into<String>) -> Self {
        Self {
            status: StatusCode::CONFLICT,
            message: message.into(),
        }
    }
    fn internal(message: impl Into<String>) -> Self {
        Self {
            status: StatusCode::INTERNAL_SERVER_ERROR,
            message: message.into(),
        }
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> axum::response::Response {
        (
            self.status,
            Json(ErrorResponse {
                error: self.message,
                fallback: true,
            }),
        )
            .into_response()
    }
}
