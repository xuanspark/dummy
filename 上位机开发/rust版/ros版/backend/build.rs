use std::{env, fs, path::{Path, PathBuf}};

fn collect_assets(root: &Path, current: &Path, output: &mut Vec<String>) {
    let entries = fs::read_dir(current).expect("读取前端资源目录失败");
    for entry in entries {
        let entry = entry.expect("读取前端资源项失败");
        let path = entry.path();
        if path.is_dir() {
            collect_assets(root, &path, output);
            continue;
        }
        let relative = path.strip_prefix(root).expect("前端资源路径无效");
        output.push(format!("/assets/{}", relative.to_string_lossy().replace('\\', "/")));
    }
}

fn main() {
    if cfg!(target_os = "windows") {
        let mut resource = winresource::WindowsResource::new();
        resource.set_icon("../../../logo/机械臂点击-透明.ico");
        resource.compile().expect("Windows 图标资源编译失败");
    }
    if env::var_os("CARGO_FEATURE_DESKTOP").is_none() {
        return;
    }
    let dir = env::var_os("T3_FRONTEND_DIST")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../frontend/dist"));
    println!("cargo:rerun-if-changed={}", dir.display());
    let mut paths = vec!["/index.html".to_owned(), "/favicon.svg".to_owned()];
    collect_assets(&dir.join("assets"), &dir.join("assets"), &mut paths);
    let mut source = String::from("match path {\n");
    for path in paths {
        let file = dir.join(&path[1..]);
        let mime = match file.extension().and_then(|ext| ext.to_str()) {
            Some("html") => "text/html; charset=utf-8",
            Some("svg") => "image/svg+xml",
            Some("js") => "text/javascript; charset=utf-8",
            Some("css") => "text/css; charset=utf-8",
            _ => panic!("不支持的前端资源: {path}"),
        };
        source.push_str(&format!("{path:?} => Some(({mime:?}, &include_bytes!({file:?})[..])),\n"));
    }
    source.push_str("_ => None,\n}");
    let target = PathBuf::from(env::var_os("OUT_DIR").unwrap()).join("assets.rs");
    fs::write(target, source).expect("写入嵌入资源索引失败");
}
