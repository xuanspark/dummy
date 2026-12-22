use axum::{
    http::{header, StatusCode, Uri},
    response::{IntoResponse, Response},
};
use serde_json::Value;
use std::{path::PathBuf, time::Duration};
use tao::{
    dpi::LogicalSize,
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, EventLoopBuilder},
    window::{Icon, WindowBuilder},
};
use wry::{WebContext, WebViewBuilder};

pub async fn asset(uri: Uri) -> Response {
    let path = match uri.path() {
        "/" => "/index.html",
        path => path,
    };
    let found: Option<(&str, &[u8])> = include!(concat!(env!("OUT_DIR"), "/assets.rs"));
    match found {
        Some((mime, content)) => ([(header::CONTENT_TYPE, mime), (header::CACHE_CONTROL, "no-store")], content).into_response(),
        None => StatusCode::NOT_FOUND.into_response(),
    }
}

fn idle(url: &str) -> bool {
    let result = ureq::get(&format!("{url}/api/status"))
        .timeout(Duration::from_secs(2))
        .call()
        .ok()
        .and_then(|r| r.into_json::<Value>().ok());
    let Some(status) = result else { return false };
    status["active"] == false && status["active_task_id"].is_null()
        && status["teaching"] == false && status["operation"]["state"] != "waiting"
        && status["requires_review"] != true
        && ((status["connected"] == false && status["port_open"] == false)
            || (status["connected"] == true && status["enabled"] == false
                && status["hand_enabled"] != true && status["queue"] == 0))
}

#[derive(Debug)]
enum Action {
    Drag,
    Minimize,
    Close,
    Checked(bool),
}

pub fn open(url: String, data: PathBuf) -> Result<(), Box<dyn std::error::Error>> {
    let events = EventLoopBuilder::<Action>::with_user_event().build();
    let handle = events.create_proxy();
    let buttons = handle.clone();
    let icon = Icon::from_rgba(include_bytes!("../icon_rgba_transparent.bin").to_vec(), 256, 256).ok();
    let window = WindowBuilder::new()
        .with_decorations(false)
        .with_title(TITLE)
        .with_window_icon(icon)
        .with_inner_size(LogicalSize::new(750, 700))
        .with_min_inner_size(LogicalSize::new(750, 700))
        .build(&events)?;
    let mut context = WebContext::new(Some(data.join("WebView2")));
    let local = format!("{url}/");
    let view = WebViewBuilder::new_with_web_context(&mut context)
        .with_url(&local)
        .with_navigation_handler(move |dest| dest == local)
        .with_new_window_req_handler(|_, _| wry::NewWindowResponse::Deny)
        .with_initialization_script(r#"window.t3Window = action => window.ipc.postMessage(action); document.addEventListener('mousedown', event => { const target = event.target; const interactive = target instanceof Element && target.closest('button, input, select, textarea, a, [role="button"]'); if (event.button === 0 && target instanceof Element && target.closest('.pywebview-drag-region') && !interactive) window.t3Window('drag'); }, true);"#)
        .with_ipc_handler(move |message| match message.body().as_str() {
            "drag" => { let _ = buttons.send_event(Action::Drag); }
            "minimize" => { let _ = buttons.send_event(Action::Minimize); }
            "close" => { let _ = buttons.send_event(Action::Close); }
            _ => {}
        })
        .build(&window)?;
    let mut checking = false;
    events.run(move |event, _, flow| {
        *flow = ControlFlow::Wait;
        match event {
            Event::UserEvent(Action::Drag) => { let _ = window.drag_window(); }
            Event::UserEvent(Action::Minimize) => window.set_minimized(true),
            Event::WindowEvent { event: WindowEvent::CloseRequested, .. }
            | Event::UserEvent(Action::Close) if !checking => {
                checking = true;
                let handle = handle.clone();
                let url = url.clone();
                std::thread::spawn(move || {
                    let _ = handle.send_event(Action::Checked(idle(&url)));
                });
            }
            Event::UserEvent(Action::Checked(true)) => {
                window.set_visible(false);
                *flow = ControlFlow::Exit;
            }
            Event::UserEvent(Action::Checked(false)) => {
                checking = false;
                let _ = view.evaluate_script("alert('请先核对设备状态、结束任务并失能或断开连接，再退出工作台。')");
            }
            _ => {}
        }
    });
}

const TITLE: &str = "T3 机械臂工作台 · Rust ROS 版";
