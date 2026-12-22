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

fn download_directory() -> Result<PathBuf, Box<dyn std::error::Error>> {
    let root = env::var_os("USERPROFILE")
        .map(PathBuf::from)
        .or_else(|| env::var_os("HOME").map(PathBuf::from))
        .ok_or("无法确定用户下载目录")?;
    Ok(env::var_os("T3_DOWNLOADS_DIR").map(PathBuf::from).unwrap_or_else(|| root.join("Downloads")))
}

const DATA_NAMESPACE: &str = "rust-local";

fn default_data_directory() -> Result<PathBuf, Box<dyn std::error::Error>> {
    let root = env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .or_else(|| env::var_os("HOME").map(PathBuf::from))
        .ok_or("无法确定本机数据目录")?;
    Ok(root
        .join("T3")
        .join(DATA_NAMESPACE)
        .join(format!("v{}", env!("CARGO_PKG_VERSION"))))
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let graphical = cfg!(feature = "desktop") && !env::args().any(|arg| arg == "--headless");
    let port = match env::args().skip_while(|arg| arg != "--port").nth(1) {
        Some(value) => value.parse::<u16>()?,
        None if graphical => 0,
        None => API_PORT,
    };
    let data = if graphical {
        default_data_directory()?
    } else {
        env::var_os("T3_DATA_DIR")
            .map(PathBuf::from)
            .unwrap_or_else(|| PathBuf::from("data"))
    };
    std::fs::create_dir_all(&data)?;
    let data = data.canonicalize()?;
    env::set_var("T3_DATA_DIR", &data);
    if graphical {
        env::set_var("T3_LOG_EXPORT_DIR", download_directory()?);
    }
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

#[cfg(test)]
mod tests {
    use super::default_data_directory;

    #[test]
    fn default_directory_contains_product_and_version() {
        let path = default_data_directory().expect("本机应有可用数据目录");
        assert!(path.ends_with(std::path::Path::new("T3/rust-local/v1.1.2")));
    }
}

use t3_serial as backend;
const DEV_ORIGIN: &str = "http://127.0.0.1:5178";
const API_PORT: u16 = 8137;
