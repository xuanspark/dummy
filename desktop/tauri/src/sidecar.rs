use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::{fs, path::Path, process::{Command, Stdio}, thread, time::{Duration, Instant}};
use std::os::windows::process::CommandExt;

static PAYLOAD: &[u8] = include_bytes!(concat!(env!("OUT_DIR"), "/backend.exe"));

#[derive(Clone, Deserialize)]
pub struct Session {
    pub application: String,
    pub version: String,
    pub pid: u32,
    pub edition: String,
    pub url: String,
    pub token: String,
    pub backend_url: Option<String>,
}

impl Session {
    fn verified(&self, edition: &str, backend: Option<&str>) -> bool {
        let Ok(url) = tauri::Url::parse(&self.url) else { return false; };
        if self.application != "t3-sidecar" || self.version != "0.2.0" || self.edition != edition
            || self.backend_url.as_deref().map(|v| v.trim_end_matches('/')) != backend.map(|v| v.trim_end_matches('/'))
            || url.scheme() != "http" || url.host_str() != Some("127.0.0.1")
            || url.path() != "/" || url.query().is_some() || url.fragment().is_some()
            || !url.username().is_empty() || url.password().is_some()
            || self.token.len() != 64 {
            return false;
        }
        let response = agent().get(&format!("{}/__desktop/health", self.url))
            .set("x-desktop-token", &self.token).call();
        response.ok().and_then(|r| r.into_json::<serde_json::Value>().ok())
            .is_some_and(|v| v["application"] == "t3-sidecar" && v["edition"] == edition)
    }

    pub fn shutdown(&self) -> bool {
        agent().post(&format!("{}/__desktop/shutdown", self.url))
            .set("x-desktop-token", &self.token).call().is_ok()
    }
}

fn agent() -> ureq::Agent {
    ureq::AgentBuilder::new().timeout(Duration::from_secs(3)).redirects(0).build()
}

pub fn ensure(cache: &Path, data: &Path, edition: &str, backend: Option<&str>) -> Result<Session, String> {
    fs::create_dir_all(data).map_err(|e| e.to_string())?;
    let ready = data.join("session.json");
    if let Ok(bytes) = fs::read(&ready) {
        if let Ok(session) = serde_json::from_slice::<Session>(&bytes) {
            if session.verified(edition, backend) {
                // 复用仍在执行任务的后台，不按进程名结束旧实例。
                return Ok(session);
            }
        }
    }
    if PAYLOAD.is_empty() {
        return Err("当前为开发构建，请通过desktop.tauri_dev启动Vite热更新入口".into());
    }
    let digest = format!("{:x}", Sha256::digest(PAYLOAD));
    let folder = cache.join(&digest);
    fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    let executable = folder.join("backend.exe");
    let intact = fs::read(&executable).ok()
        .is_some_and(|bytes| format!("{:x}", Sha256::digest(bytes)) == digest);
    if !intact {
        fs::write(&executable, PAYLOAD).map_err(|e| e.to_string())?;
    }
    // 每次用独立就绪文件，避免把历史会话误认为本次启动成功。
    let fresh = data.join(format!("ready-{}.json", std::process::id()));
    let mut command = Command::new(executable);
    command.args(["--edition", edition, "--data-dir"]).arg(data)
        .arg("--ready-file").arg(&fresh)
        .stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null())
        .creation_flags(0x08000000);
    if let Some(url) = backend {
        command.args(["--backend-url", url]);
    }
    let mut child = command.spawn().map_err(|e| e.to_string())?;
    let deadline = Instant::now() + Duration::from_secs(90);
    while Instant::now() < deadline {
        if let Ok(bytes) = fs::read(&fresh) {
            if let Ok(session) = serde_json::from_slice::<Session>(&bytes) {
                if session.pid == child.id() && session.verified(edition, backend) {
                    fs::write(&ready, bytes).map_err(|e| e.to_string())?;
                    return Ok(session);
                }
            }
        }
        if let Some(status) = child.try_wait().map_err(|e| e.to_string())? {
            return Err(format!("Python侧车启动失败：{status}，请查看用户数据目录日志"));
        }
        thread::sleep(Duration::from_millis(250));
    }
    Err("Python侧车尚未就绪；已保留进程供检查，未强制结束".into())
}
