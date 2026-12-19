#![cfg_attr(all(windows, feature = "desktop"), windows_subsystem = "windows")]

#[cfg(feature = "desktop")]
mod desktop;

use axum::{
    extract::Request,
    http::{header, StatusCode},
    middleware::{self, Next},
    response::Response,
};
use std::{env, path::PathBuf};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let graphical = cfg!(feature = "desktop") && !env::args().any(|arg| arg == "--headless");
    let port = match env::args().skip_while(|arg| arg != "--port").nth(1) {
        Some(value) => value.parse::<u16>()?,
        None if graphical => 0,
        None => API_PORT,
    };
    let data = match env::var_os("T3_DATA_DIR") {
        Some(dir) => PathBuf::from(dir),
        None if cfg!(feature = "desktop") => PathBuf::from(env::var("LOCALAPPDATA")?)
            .join("T3").join(env!("CARGO_PKG_NAME")),
        None => PathBuf::from("data"),
    };
    std::fs::create_dir_all(&data)?;
    let data = data.canonicalize()?;
    env::set_var("T3_DATA_DIR", &data);
    let runtime = tokio::runtime::Builder::new_multi_thread()
        .worker_threads(3)
        .enable_all()
        .build()?;
    let _guard = runtime.enter();
    let socket = runtime.block_on(tokio::net::TcpListener::bind(("127.0.0.1", port)))?;
    let address = socket.local_addr()?.to_string();
    let url = format!("http://{address}");
    let expected = url.clone();
    let router = backend::router();
    #[cfg(feature = "desktop")]
    let router = router.fallback(axum::routing::get(desktop::asset));
    let app = router.layer(middleware::from_fn(move |request: Request, next: Next| {
        let host = request.headers().get(header::HOST).and_then(|v| v.to_str().ok());
        let origin = request.headers().get(header::ORIGIN);
        let allowed = host == Some(&address) && origin.is_none_or(|v| {
            v == expected.as_str() || (!graphical && v == DEV_ORIGIN)
        });
        async move {
            if !allowed {
                return Response::builder().status(StatusCode::FORBIDDEN).body(axum::body::Body::empty()).unwrap();
            }
            next.run(request).await
        }
    }));
    let service = runtime.spawn(async move {
        axum::serve(socket, app).await
    });
    #[cfg(feature = "desktop")]
    if graphical {
        return desktop::open(url, data);
    }
    println!("{url}");
    runtime.block_on(service)??;
    Ok(())
}

use t3_serial as backend;
const DEV_ORIGIN: &str = "http://127.0.0.1:5179";
const API_PORT: u16 = 8137;
