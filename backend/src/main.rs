use dummy_parameter_backend::{build_router, AppState};
use std::{env, net::SocketAddr, sync::Arc};
use tokio::net::TcpListener;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let port = env::var("PARAMETER_BACKEND_PORT")
        .ok()
        .and_then(|value| value.parse::<u16>().ok())
        .unwrap_or(8190);
    let address = SocketAddr::from(([127, 0, 0, 1], port));
    let state = Arc::new(AppState::new());
    let listener = TcpListener::bind(address).await?;

    println!("参数计算器 Rust 后端已启动：http://{address}");
    axum::serve(listener, build_router(state)).await?;
    Ok(())
}
