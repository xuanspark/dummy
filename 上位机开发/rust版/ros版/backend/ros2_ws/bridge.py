"""Rust 专用 ROS 2 通信入口，只在回环地址接收服务和动作请求。"""

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
import re
import signal

from gateway import RosRuntime
from robot_link.device import QUERIES, validate_command
from robot_link.teaching import read_point, target_mode


def call(node, op, payload):
    if op == "status":
        return node.status()
    if op in ("ports", "logs", "disconnect", "connect", "teach_prepare"):
        return node.device_operation(op, payload)
    if op == "command":
        command = validate_command(payload.get("command"))
        if command.split()[0] not in QUERIES and payload.get("confirmed") is not True:
            raise ValueError("请先确认现场条件")
        return node.device_operation("command", {"command": command})
    if op in ("teach_point", "teach_origin"):
        return read_point(node, origin=op == "teach_origin")
    if op == "teach_mode":
        enabled = payload["enabled"]
        supported = payload.get("supported_by_operator", False)
        if type(enabled) is not bool or type(supported) is not bool:
            raise ValueError("示教状态必须为布尔值")
        mode = target_mode(enabled, payload.get("mode"))
        if mode == "DRAG" and not supported:
            raise ValueError("请先扶稳机械臂并确认")
        return node.set_teach(enabled, mode, supported)
    task_id = payload.get("task_id", "")
    if not re.fullmatch(r"[0-9a-f]{32}", task_id):
        raise ValueError("无效的任务编号")
    if op == "submit":
        return node.submit(task_id, payload["snapshot"])
    if op == "events":
        return node.task_events(task_id, payload["after"])
    if op == "control" and payload.get("command") in ("pause", "resume", "cancel", "stop"):
        return node.control(task_id, payload["command"])
    raise ValueError("未知的桥接操作")


class Handler(BaseHTTPRequestHandler):
    timeout = 8

    def log_message(self, *args):
        # 避免把轮询和动作参数输出到系统日志。
        pass

    def reply(self, code, data):
        raw = json.dumps(data, ensure_ascii=False, allow_nan=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("X-T3-ROS", "1")
        self.end_headers()
        self.wfile.write(raw)

    def do_POST(self):
        if (self.path != "/ros/v1" or self.headers.get("Origin")
                or self.headers.get("X-T3-ROS") != "1"
                or self.headers.get_content_type() != "application/json"):
            self.reply(403, {"detail": "不允许的桥接请求"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 8 * 1024 * 1024:
                raise ValueError("桥接数据长度异常")
            data = json.loads(self.rfile.read(length))
            if not isinstance(data, dict) or not isinstance(data.get("payload"), dict):
                raise ValueError("桥接参数格式错误")
            result = call(self.server.node, data["op"], data["payload"])
        except (TypeError, KeyError, ValueError) as exc:
            self.reply(422, {"detail": str(exc)})
        except Exception as exc:
            self.reply(503, {"detail": str(exc)})
        else:
            self.reply(200, result)


def shutdown(_signum, _frame):
    raise KeyboardInterrupt


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", int(os.environ.get("T3_ROS_PORT", "8018"))), Handler) as server:
        server.node = RosRuntime()
        signal.signal(signal.SIGTERM, shutdown)
        signal.signal(signal.SIGINT, shutdown)
        print("ROS 2 适配节点已启动：", server.server_address)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            server.node.close()
