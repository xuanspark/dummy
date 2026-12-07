#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod sidecar;

use fs2::FileExt;
use std::{fs::{self, OpenOptions}, sync::{Arc, atomic::{AtomicBool, Ordering}}};
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder, WindowEvent};

fn argument(name: &str) -> Option<String> {
    let args: Vec<_> = std::env::args().collect();
    args.windows(2).find(|pair| pair[0] == name).map(|pair| pair[1].clone())
}

fn main() {
    tauri::Builder::default().setup(|app| {
        let edition = argument("--edition").unwrap_or_else(|| "local".into());
        if !["local", "ros2"].contains(&edition.as_str()) {
            return Err("版本参数必须为local或ros2".into());
        }
        let data = app.path().app_local_data_dir()?.join(&edition);
        fs::create_dir_all(&data)?;
        let lock = OpenOptions::new().read(true).write(true).create(true).truncate(false)
            .open(data.join("window.lock"))?;
        if lock.try_lock_exclusive().is_err() {
            return Err("此版本桌面窗口已运行，请从任务栏打开".into());
        }
        app.manage(lock);
        let dev_url = if cfg!(debug_assertions) { std::env::var("T3_DEV_URL").ok() } else { None };
        let backend = argument("--backend-url");
        if edition == "ros2" && dev_url.is_none() && backend.is_none() {
            return Err("ROS版需要通过--backend-url指定实际ROS后端地址".into());
        }
        let session = if dev_url.is_some() { None } else {
            Some(sidecar::ensure(&app.path().app_cache_dir()?, &data, &edition, backend.as_deref())?)
        };
        let url = tauri::Url::parse(dev_url.as_deref().unwrap_or_else(|| &session.as_ref().unwrap().url))?;
        if url.scheme() != "http" || url.host_str() != Some("127.0.0.1") {
            return Err("桌面窗口只加载本机服务".into());
        }
        let shown = std::env::args().any(|value| value == "--show");
        let window = WebviewWindowBuilder::new(app, "main", WebviewUrl::External(url))
            .title("T3机械臂控制台 · 开发验证版")
            .inner_size(1060.0, 820.0).min_inner_size(760.0, 620.0)
            .focused(shown).visible(shown).build()?;
        if !shown {
            window.minimize()?;
            window.show()?;
        }
        let allowed = Arc::new(AtomicBool::new(false));
        let pending = Arc::new(AtomicBool::new(false));
        let handle = window.clone();
        window.on_window_event(move |event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                if let Some(session) = session.as_ref() {
                    if allowed.load(Ordering::SeqCst) { return; }
                    api.prevent_close();
                    if pending.swap(true, Ordering::SeqCst) { return; }
                    let (session, allowed, pending, handle) = (session.clone(), allowed.clone(), pending.clone(), handle.clone());
                    std::thread::spawn(move || {
                        if session.shutdown() {
                            allowed.store(true, Ordering::SeqCst);
                            let _ = handle.close();
                        } else {
                            let _ = handle.set_title("T3 · 请先结束任务、退出示教并失能，再关闭窗口");
                            pending.store(false, Ordering::SeqCst);
                        }
                    });
                }
            }
        });
        Ok(())
    }).run(tauri::generate_context!()).expect("桌面启动失败，请检查用户数据目录日志");
}
