use crate::device::{list_usb_ports, DeviceSession, PortInfo, DEFAULT_BAUDRATE};
use crate::protocol::DeviceStatus;
use axum::{
    body::Body,
    extract::State,
    http::{header, HeaderValue, Method, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use reqwest::Client;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tower_http::cors::{AllowOrigin, CorsLayer};

pub struct AppState {
    pub session: Mutex<Option<Arc<DeviceSession>>>,
    pub http_client: Client,
}

impl AppState {
    pub fn new() -> Self {
        Self {
            session: Mutex::new(None),
            http_client: Client::builder()
                .timeout(Duration::from_secs(120))
                .build()
                .expect("failed to build AI HTTP client"),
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

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
struct AiProxyRequest {
    endpoint: String,
    #[serde(rename = "apiKey", default)]
    api_key: String,
    body: Option<Value>,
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
        .route("/api/ai/models", post(ai_models))
        .route("/api/ai/chat", post(ai_chat))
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

fn parse_ai_endpoint(value: &str) -> Result<reqwest::Url, ApiError> {
    let endpoint =
        reqwest::Url::parse(value.trim()).map_err(|_| ApiError::bad_request("AI 接口地址无效"))?;
    if !matches!(endpoint.scheme(), "http" | "https") {
        return Err(ApiError::bad_request("AI 接口地址必须使用 HTTP 或 HTTPS"));
    }
    Ok(endpoint)
}

fn add_ai_authorization(
    request: reqwest::RequestBuilder,
    api_key: &str,
) -> reqwest::RequestBuilder {
    if api_key.trim().is_empty() {
        request
    } else {
        request.bearer_auth(api_key.trim())
    }
}

async fn forward_ai_response(response: reqwest::Response) -> Response {
    let status =
        StatusCode::from_u16(response.status().as_u16()).unwrap_or(StatusCode::BAD_GATEWAY);
    let content_type = response
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .map(str::to_owned)
        .unwrap_or_else(|| "application/json".to_owned());
    let body = response.text().await.unwrap_or_default();

    Response::builder()
        .status(status)
        .header(header::CONTENT_TYPE, content_type)
        .body(Body::from(body))
        .unwrap_or_else(|_| Response::new(Body::from("AI 上游响应无法返回")))
}

async fn ai_models(
    State(state): State<Arc<AppState>>,
    Json(payload): Json<AiProxyRequest>,
) -> Result<Response, ApiError> {
    let endpoint = parse_ai_endpoint(&payload.endpoint)?;
    let request = add_ai_authorization(state.http_client.get(endpoint), &payload.api_key);
    let response = request
        .send()
        .await
        .map_err(|error| ApiError::bad_gateway(format!("AI 模型列表请求失败：{error}")))?;
    Ok(forward_ai_response(response).await)
}

async fn ai_chat(
    State(state): State<Arc<AppState>>,
    Json(payload): Json<AiProxyRequest>,
) -> Result<Response, ApiError> {
    let endpoint = parse_ai_endpoint(&payload.endpoint)?;
    let body = payload
        .body
        .ok_or_else(|| ApiError::bad_request("AI 请求内容不能为空"))?;
    let request = add_ai_authorization(
        state
            .http_client
            .post(endpoint)
            .header(header::CONTENT_TYPE, "application/json")
            .json(&body),
        &payload.api_key,
    );
    let response = request
        .send()
        .await
        .map_err(|error| ApiError::bad_gateway(format!("AI 请求失败：{error}")))?;
    Ok(forward_ai_response(response).await)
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
    fn bad_gateway(message: impl Into<String>) -> Self {
        Self {
            status: StatusCode::BAD_GATEWAY,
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
