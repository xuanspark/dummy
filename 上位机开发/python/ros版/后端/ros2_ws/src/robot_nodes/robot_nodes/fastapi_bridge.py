"""ROS 2 到 FastAPI 的状态桥接节点。"""

import json

from rclpy.node import Node
from robot_interfaces.msg import RobotStatus
from robot_interfaces.srv import ControlTask
from std_msgs.msg import String

from .fastapi_client import FastApiClient
from .common import spin_node


class FastApiBridgeNode(Node):
    """周期调用 FastAPI，并将返回状态转换为 ROS 2 消息。"""

    def __init__(self, context=None, base_url=None):
        super().__init__("fastapi_bridge", context=context)
        base_url = self.declare_parameter("base_url", base_url or "http://127.0.0.1:8016").value
        timeout = self.declare_parameter("timeout", 2.0).value
        period = self.declare_parameter("poll_period", 0.5).value
        if not isinstance(base_url, str) or not base_url:
            raise ValueError("FastAPI 地址必须为非空字符串")
        if not isinstance(timeout, (int, float)) or timeout <= 0:
            raise ValueError("FastAPI 超时必须为正数")
        if not isinstance(period, (int, float)) or period <= 0:
            raise ValueError("状态轮询周期必须为正数")
        self.client = FastApiClient(base_url, timeout)
        self.health_pub = self.create_publisher(String, "/bridge/fastapi_health", 10)
        self.status_pub = self.create_publisher(RobotStatus, "/bridge/robot_status", 10)
        self.create_service(ControlTask, "/bridge/task_control", self.control_task)
        self.last_error = ""
        self.create_timer(float(period), self.poll)
        self.get_logger().info(f"FastAPI 桥接已启动：{base_url}")

    def poll(self):
        try:
            health = self.client.health()
            status = self.client.status()
            self.health_pub.publish(String(data=json.dumps(health, ensure_ascii=False)))
            self.status_pub.publish(self.to_status_message(status))
            if self.last_error:
                self.get_logger().info("FastAPI 已恢复连接")
                self.last_error = ""
        except RuntimeError as exc:
            message = str(exc)
            self.health_pub.publish(String(data=json.dumps({"ok": False, "message": message}, ensure_ascii=False)))
            if message != self.last_error:
                self.get_logger().warning(message)
                self.last_error = message

    def control_task(self, request, response):
        try:
            result = self.client.control_task(request.task_id, request.command)
            response.accepted = bool(result.get("accepted", False))
            response.message = str(result.get("message", "FastAPI 已返回任务控制结果"))
        except RuntimeError as exc:
            response.message = str(exc)
        return response

    def to_status_message(self, status):
        joints = [float(value) for value in status.get("joints_deg", [])[:6]]
        joints.extend([0.0] * (6 - len(joints)))
        return RobotStatus(
            stamp=self.get_clock().now().to_msg(),
            simulation=bool(status.get("simulation", False)),
            connected=bool(status.get("connected", False)),
            enabled=bool(status.get("enabled", False)),
            homed=bool(status.get("homed", False)),
            teaching=bool(status.get("teaching", False)),
            active=bool(status.get("active", False)),
            joints_deg=joints,
            hand_percent=float(status.get("hand_percent", 0.0)),
        )

    def prepare_shutdown(self):
        """桥接节点不持有运动任务，关闭时无需发送停止命令。"""
        return None


def main(args=None):
    spin_node(FastApiBridgeNode, args)
