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
use std::{path::PathBuf, sync::Arc};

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
    }))
}

fn app(state: Shared) -> Router {
    use api::*;
    Router::new()
        .route("/api/health", get(health))
        .route("/api/status", get(status))
        .route("/ws/status", get(ws))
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
