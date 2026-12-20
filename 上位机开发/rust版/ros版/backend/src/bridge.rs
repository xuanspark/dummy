use crate::{unavailable, Error, Result};
use axum::{
    body::Bytes,
    http::{Request, StatusCode},
};
use http_body_util::{BodyExt, Full, Limited};
use hyper::client::conn::http1;
use hyper_util::rt::TokioIo;
use serde_json::{json, Value};
use std::{net::SocketAddr, time::Duration};
use tokio::{net::TcpStream, time::timeout};

pub struct Bridge {
    address: Option<SocketAddr>,
}

impl Bridge {
    pub fn new() -> Self {
        let url = std::env::var("T3_ROS_URL").unwrap_or_else(|_| "http://127.0.0.1:18018".into());
        Self {
            address: endpoint(&url),
        }
    }

    #[cfg(test)]
    pub fn test(address: SocketAddr) -> Self {
        Self {
            address: Some(address),
        }
    }

    pub async fn rpc(&self, op: &str, payload: Value) -> Result<Value> {
        let seconds = match op {
            "status" | "events" => 2,
            "command" | "connect" => 103,
            "teach_mode" | "control" | "disconnect" => 14,
            _ => 8,
        };
        timeout(Duration::from_secs(seconds), self.exchange(op, payload))
            .await
            .map_err(|_| unavailable("ROS 2 适配节点应答超时，未自动重发，请核对设备"))?
    }

    // 每笔请求独占连接；急停不会被长耗时动作占用的连接阻塞。
    async fn exchange(&self, op: &str, payload: Value) -> Result<Value> {
        let addr = self
            .address
            .ok_or_else(|| unavailable("T3_ROS_URL 必须指向回环地址的 HTTP 端口"))?;
        let stream = timeout(Duration::from_millis(450), TcpStream::connect(addr))
            .await
            .map_err(|_| unavailable("连接 ROS 2 适配节点超时"))?
            .map_err(|_| unavailable("ROS 2 适配节点未连接，请检查虚拟机和端口转发"))?;
        let (mut sender, io) = http1::handshake(TokioIo::new(stream))
            .await
            .map_err(|_| unavailable("ROS 2 通信初始化失败"))?;
        tokio::spawn(async move {
            let _ = io.await;
        });
        let data = json!({"op":op, "payload":payload}).to_string();
        let req = Request::post("/ros/v1")
            .header("Host", addr.to_string())
            .header("Content-Type", "application/json")
            .header("X-T3-ROS", "1")
            .header("Connection", "close")
            .body(Full::new(Bytes::from(data)))
            .map_err(|_| unavailable("无法构建 ROS 2 请求"))?;
        let response = sender
            .send_request(req)
            .await
            .map_err(|_| unavailable("ROS 2 通信中断，未重发，请核对设备"))?;
        if !response.headers().get("X-T3-ROS").is_some_and(|v| v == "1") {
            return Err(unavailable("目标不是本版 ROS 2 适配节点"));
        }
        let code = response.status();
        let bytes = Limited::new(response.into_body(), 8 * 1024 * 1024)
            .collect()
            .await
            .map_err(|_| unavailable("ROS 2 应答缺失或过长"))?
            .to_bytes();
        let json: Value =
            serde_json::from_slice(&bytes).map_err(|_| unavailable("ROS 2 应答格式错误"))?;
        if !code.is_success() {
            return Err(Error(
                if code.is_client_error() {
                    code
                } else {
                    StatusCode::SERVICE_UNAVAILABLE
                },
                json["detail"].as_str().unwrap_or("ROS 2 操作被拒绝").into(),
            ));
        }
        Ok(json)
    }

    pub async fn status(&self) -> Value {
        let started = std::time::Instant::now();
        match self.rpc("status", json!({})).await {
            Ok(mut s) if s["runtime"] == "ros2_rust" => {
                let elapsed = started.elapsed().as_millis() as u64;
                let age = s["ros_status_age_ms"]
                    .as_u64()
                    .map(|v| v.saturating_add(elapsed));
                let device = s["status_age_ms"]
                    .as_u64()
                    .map(|v| v.saturating_add(elapsed));
                s["connected"] = json!(
                    s["connected"] == true
                        && age.is_some_and(|a| a < 2000)
                        && device.is_some_and(|a| a < 3000)
                );
                s["status_age_ms"] = json!(device);
                s["ros_status_age_ms"] = json!(age);
                s["bridge_online"] = json!(true);
                s
            }
            Ok(_) => offline("ROS 2 工作区不匹配"),
            Err(error) => offline(&error.1),
        }
    }
}

fn endpoint(raw: &str) -> Option<SocketAddr> {
    let endpoint = raw.strip_prefix("http://")?.trim_end_matches('/');
    let local = endpoint
        .strip_prefix("localhost:")
        .map(|port| format!("127.0.0.1:{port}"));
    let addr = local
        .as_deref()
        .unwrap_or(endpoint)
        .parse::<SocketAddr>()
        .ok()?;
    (addr.ip().is_loopback() && addr.port() != 0).then_some(addr)
}

fn offline(message: &str) -> Value {
    json!({"runtime":"ros2_rust","bridge_online":false,"connected":false,"enabled":false,
           "simulation":false,"active":false,"teaching":false,"queue":null,"port_open":false,
           "nodes":[],"state":"OFFLINE","fault":"unknown","active_task_id":null,"last_error":message})
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rejects_external_or_malformed_endpoint() {
        assert!(endpoint("http://localhost:8018/").is_some());
        assert!(endpoint("http://192.168.0.2:8018").is_none());
        assert!(endpoint("http://127.0.0.1:8018/redirect").is_none());
    }
}
