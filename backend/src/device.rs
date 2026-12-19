use crate::protocol::{
    is_complete, parse_parameters, parse_response_line, parse_status, validate_read_command,
    DeviceStatus, ParameterSnapshot,
};
use chrono::Utc;
use serde::Serialize;
use serialport::{ClearBuffer, SerialPort, SerialPortType};
use std::{
    io::{ErrorKind, Read, Write},
    sync::{
        atomic::{AtomicU32, Ordering},
        Mutex,
    },
    time::{Duration, Instant},
};

pub const DEFAULT_BAUDRATE: u32 = 115200;

#[derive(Debug, Clone, Serialize)]
pub struct PortInfo {
    pub device: String,
    pub name: String,
    #[serde(rename = "portType")]
    pub port_type: String,
    pub recognized: bool,
    pub manufacturer: Option<String>,
    pub product: Option<String>,
    #[serde(rename = "serialNumber")]
    pub serial_number: Option<String>,
    pub vid: Option<u16>,
    pub pid: Option<u16>,
}

pub fn list_usb_ports() -> Result<Vec<PortInfo>, String> {
    let ports = serialport::available_ports().map_err(|error| format!("无法枚举串口：{error}"))?;
    Ok(ports
        .into_iter()
        .filter_map(|port| match port.port_type {
            SerialPortType::UsbPort(info) => Some(PortInfo {
                device: port.port_name.clone(),
                name: info
                    .product
                    .clone()
                    .or_else(|| info.manufacturer.clone())
                    .unwrap_or_else(|| "USB 设备".into()),
                port_type: "usb".into(),
                recognized: true,
                manufacturer: info.manufacturer,
                product: info.product,
                serial_number: info.serial_number,
                vid: Some(info.vid),
                pid: Some(info.pid),
            }),
            _ => None,
        })
        .collect())
}

pub struct DeviceSession {
    pub port: String,
    pub baudrate: u32,
    pub session_id: String,
    serial: Mutex<Box<dyn SerialPort>>,
    request_id: AtomicU32,
    operation: Mutex<()>,
    status: Mutex<Option<DeviceStatus>>,
    parameters: Mutex<Option<ParameterSnapshot>>,
}

impl DeviceSession {
    pub fn connect(port: String, baudrate: u32) -> Result<Self, String> {
        if baudrate == 0 {
            return Err("波特率必须是大于0的整数".into());
        }
        if !list_usb_ports()?.iter().any(|item| item.device == port) {
            return Err("请选择已识别的 USB 串口设备".into());
        }
        let serial = serialport::new(&port, baudrate)
            .timeout(Duration::from_millis(100))
            .open()
            .map_err(|error| format!("无法打开串口 {port}：{error}"))?;
        let session = Self {
            port,
            baudrate,
            session_id: format!("{}-{}", std::process::id(), Utc::now().timestamp_micros()),
            serial: Mutex::new(serial),
            request_id: AtomicU32::new(0),
            operation: Mutex::new(()),
            status: Mutex::new(None),
            parameters: Mutex::new(None),
        };
        let lines = session.request("#STATUS")?;
        let status = parse_status(&lines)?;
        *session.status.lock().unwrap() = Some(status);
        Ok(session)
    }

    pub fn status(&self) -> Option<DeviceStatus> {
        self.status.lock().unwrap().clone()
    }

    pub fn parameters(&self) -> Option<ParameterSnapshot> {
        self.parameters.lock().unwrap().clone()
    }

    pub fn read_parameters(&self) -> Result<ParameterSnapshot, String> {
        let _operation = self.operation.lock().map_err(|_| "设备操作锁已损坏")?;
        let status_lines = self.request("#STATUS")?;
        let status = parse_status(&status_lines)?;
        status.ensure_safe_for_read()?;
        *self.status.lock().unwrap() = Some(status);

        let limit_lines = self.request("#GETLIMIT all")?;
        let pid_lines = self.request("#GETPID all")?;
        let snapshot = parse_parameters(
            &limit_lines,
            &pid_lines,
            Utc::now().to_rfc3339(),
            self.session_id.clone(),
            self.port.clone(),
            self.baudrate,
        )?;
        *self.parameters.lock().unwrap() = Some(snapshot.clone());
        Ok(snapshot)
    }

    pub fn request(&self, command: &str) -> Result<Vec<String>, String> {
        let command = validate_read_command(command)?;
        let id = self
            .request_id
            .fetch_add(1, Ordering::Relaxed)
            .saturating_add(1);
        let frame = format!("T:{id} {command}\n");
        let mut serial = self.serial.lock().map_err(|_| "串口锁已损坏")?;
        serial
            .clear(ClearBuffer::Input)
            .map_err(|error| format!("清理串口输入缓存失败：{error}"))?;
        serial
            .write_all(frame.as_bytes())
            .map_err(|error| format!("发送只读查询失败：{error}"))?;
        serial
            .flush()
            .map_err(|error| format!("刷新串口发送缓存失败：{error}"))?;

        let deadline = Instant::now() + Duration::from_secs(3);
        let mut pending = Vec::new();
        let mut buffer = Vec::new();
        let mut bytes = [0u8; 512];
        while Instant::now() < deadline {
            match serial.read(&mut bytes) {
                Ok(size) => buffer.extend_from_slice(&bytes[..size]),
                Err(error) if error.kind() == ErrorKind::TimedOut => continue,
                Err(error) => return Err(format!("读取串口回执失败：{error}")),
            }
            while let Some(index) = buffer.iter().position(|byte| *byte == b'\n') {
                let line = String::from_utf8_lossy(&buffer[..index]).to_string();
                buffer.drain(..=index);
                let (reply_id, body) = parse_response_line(&line)?;
                if reply_id != id {
                    return Err(format!("串口事务号不匹配，期望 {id}，收到 {reply_id}"));
                }
                if body.contains("Error:") {
                    return Err(format!("设备拒绝只读查询：{body}"));
                }
                pending.push(body.clone());
                if is_complete(command, &body) {
                    return Ok(pending);
                }
            }
        }
        Err(format!("设备回执超时，未自动重发：{command}"))
    }
}
