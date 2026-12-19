use std::{env, fs, path::PathBuf};

fn main() {
    println!("cargo:rerun-if-env-changed=T3_SIDECAR_PAYLOAD");
    let output = PathBuf::from(env::var_os("OUT_DIR").unwrap()).join("backend.exe");
    match env::var_os("T3_SIDECAR_PAYLOAD") {
        Some(source) => {
            println!("cargo:rerun-if-changed={}", PathBuf::from(&source).display());
            fs::copy(source, output).expect("无法嵌入Python侧车");
        }
        None if env::var("PROFILE").as_deref() == Ok("debug") => {
            fs::write(output, []).unwrap();
        }
        None => panic!("发布构建必须由desktop.package提供Python侧车，不能生成空壳"),
    }
    let attributes = tauri_build::Attributes::new().windows_attributes(
        tauri_build::WindowsAttributes::new().window_icon_path("ui/icon.ico")
    );
    tauri_build::try_build(attributes).expect("Tauri资源生成失败");
}
