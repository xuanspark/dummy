mod api;
mod bridge;
mod model;
mod store;
#[cfg(test)]
mod tests;

use axum::{
    extract::DefaultBodyLimit,
    http::StatusCode,
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use serde_json::{json, Value};
use std::{fs, path::{Path, PathBuf}, sync::Arc};

#[derive(Debug)]
struct Error(StatusCode, String);
type Result<T> = std::result::Result<T, Error>;
type Output = Result<Json<Value>>;

fn invalid(message: impl Into<String>) -> Error {
    Error(StatusCode::UNPROCESSABLE_ENTITY, message.into())
}

fn unavailable(message: impl Into<String>) -> Error {
    Error(StatusCode::SERVICE_UNAVAILABLE, message.into())
}

impl From<rusqlite::Error> for Error {
    fn from(err: rusqlite::Error) -> Self {
        use rusqlite::{Error as Sql, ErrorCode};
        match err {
            Sql::QueryReturnedNoRows => Error(StatusCode::NOT_FOUND, "找不到指定记录".into()),
            Sql::SqliteFailure(e, _) if e.code == ErrorCode::ConstraintViolation => {
                invalid("记录已存在，请检查程序名称或任务编号")
            }
            _ => unavailable(format!("本地数据库异常：{err}")),
        }
    }
}

impl IntoResponse for Error {
    fn into_response(self) -> Response {
        (self.0, Json(json!({"detail":self.1}))).into_response()
    }
}

struct App {
    store: store::Store,
    ros: bridge::Bridge,
}

type Shared = Arc<App>;

pub fn router() -> Router {
    let root = std::env::var_os("T3_DATA_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("data"));
    std::fs::create_dir_all(&root).expect("创建 ROS 上位机数据目录失败");
    let store = store::Store::open(&root.join("ros.sqlite3")).expect("初始化 ROS 上位机数据库失败");
    app(Arc::new(App {
        store,
        ros: bridge::Bridge::new(),
    }), root)
}

fn export_logs(root: PathBuf, body: Value) -> Result<Json<Value>> {
    let filename = body["filename"].as_str().unwrap_or("");
    let content = body["content"].as_str().ok_or_else(|| invalid("日志文件名或内容无效"))?;
    let safe_name = Path::new(filename)
        .file_name()
        .and_then(|value| value.to_str())
        .filter(|value| !value.is_empty() && value.ends_with(".txt"))
        .ok_or_else(|| invalid("日志文件名或内容无效"))?;
    let directory = std::env::var_os("T3_LOG_EXPORT_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|| root.join("logs"));
    fs::create_dir_all(&directory).map_err(|error| unavailable(format!("无法创建日志目录：{error}")))?;
    let mut path = directory.join(safe_name);
    if path.exists() {
        let stem = Path::new(safe_name).file_stem().and_then(|value| value.to_str()).unwrap_or("日志");
        let mut index = 2;
        loop {
            let candidate = directory.join(format!("{stem}-{index}.txt"));
            if !candidate.exists() {
                path = candidate;
                break;
            }
            index += 1;
        }
    }
    let data = format!("\u{feff}{content}\n");
    fs::write(&path, data.as_bytes()).map_err(|error| unavailable(format!("无法保存日志：{error}")))?;
    Ok(Json(json!({"path":path.to_string_lossy(),"filename":path.file_name().and_then(|value|value.to_str()).unwrap_or(safe_name),"bytes":data.len()})))
}

fn app(state: Shared, root: PathBuf) -> Router {
    use api::*;
    Router::new()
        .route("/api/health", get(health))
        .route("/api/status", get(status))
        .route("/ws/status", get(ws))
        .route("/api/logs/export", post(move |Json(body): Json<Value>| {
            let directory = root.clone();
            async move { export_logs(directory, body) }
        }))
        .route("/api/device/commands", get(commands))
        .route("/api/device/ports", get(ports))
        .route("/api/device/logs", get(logs))
        .route("/api/device/connect", post(connect))
        .route("/api/device/disconnect", post(disconnect))
        .route("/api/device/command", post(command))
        .route("/api/settings", get(settings).put(update_settings))
        .route("/api/settings/limits", get(limits))
        .route("/api/teach/prepare", post(prepare))
        .route("/api/teach/point", get(point))
        .route("/api/teach/origin", post(origin))
        .route("/api/teach/mode", post(teach_mode))
        .route("/api/programs", get(programs).post(create))
        .route(
            "/api/programs/{id}",
            get(program).put(update).delete(remove),
        )
        .route("/api/programs/{id}/record", post(record))
        .route("/api/programs/{id}/run", post(run))
        .route("/api/motion", post(motion))
        .route("/api/tasks", get(tasks))
        .route("/api/tasks/{id}", get(task))
        .route("/api/tasks/{id}/control", post(control))
        .layer(DefaultBodyLimit::max(8 * 1024 * 1024))
        .with_state(state)
}
