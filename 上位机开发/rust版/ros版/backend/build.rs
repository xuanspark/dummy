use std::{env, fs, path::PathBuf};

fn main() {
    if cfg!(target_os = "windows") {
        let mut resource = winresource::WindowsResource::new();
        resource.set_icon("../../../logo/机械臂点击.ico");
        resource.compile().expect("Windows 图标资源编译失败");
    }
    if env::var_os("CARGO_FEATURE_DESKTOP").is_none() {
        return;
    }
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../frontend/dist");
    println!("cargo:rerun-if-changed={}", dir.display());
    let html = fs::read_to_string(dir.join("index.html")).expect("请先构建本版前端");
    let mut paths = vec!["/index.html".to_owned(), "/favicon.svg".to_owned()];
    // 只嵌入当前入口实际引用的产物，防止旧版散列文件跟随发布。
    paths.extend(html.split('"').filter(|item| item.starts_with("/assets/")).map(String::from));
    let mut source = String::from("match path {\n");
    for path in paths {
        let file = dir.join(&path[1..]);
        let mime = match file.extension().and_then(|ext| ext.to_str()) {
            Some("html") => "text/html; charset=utf-8",
            Some("svg") => "image/svg+xml",
            Some("js") => "text/javascript; charset=utf-8",
            Some("css") => "text/css; charset=utf-8",
            _ => panic!("未支持的前端资源: {path}"),
        };
        source.push_str(&format!("{path:?} => Some(({mime:?}, &include_bytes!({file:?})[..])),\n"));
    }
    source.push_str("_ => None,\n}");
    let target = PathBuf::from(env::var_os("OUT_DIR").unwrap()).join("assets.rs");
    fs::write(target, source).unwrap();
}
