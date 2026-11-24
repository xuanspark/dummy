"""模拟设备驱动节点；基础版明确拒绝真实串口模式。"""

import math
import threading

from rclpy.action import ActionServer, CancelResponse, GoalResponse
from rclpy.callback_groups import ReentrantCallbackGroup
from rclpy.node import Node
from rclpy.qos import qos_profile_sensor_data
from sensor_msgs.msg import JointState
from std_msgs.msg import Header

from robot_core.engine import RunControl, RunInterrupted
from robot_core.models import JOINT_LIMITS, finite_number
from robot_core.simulator import SimulatedRobot
from robot_interfaces.action import ExecuteStep
from robot_interfaces.msg import RobotStatus
from robot_interfaces.srv import GetLimits, SetParameter, SetTeachMode

from .common import point_from_message, spin_node


class DriverNode(Node):
    def __init__(self, context=None):
        super().__init__("robot_driver", context=context)
        mode = self.declare_parameter("mode", "simulation").value
        if mode != "simulation":
            raise ValueError("基础版仅实现模拟设备，真实串口适配尚未实现")
        self.robot = SimulatedRobot()
        self.lock = threading.RLock()
        self.busy = False
        self.goal_handle = None
        self.control = None
        self.parameters = {node: {} for node in range(1, 8)}
        self.parameter_names = {"ACC", "SPEED", "CURRENT", "KP", "KI", "KD", "KV"}
        self.group = ReentrantCallbackGroup()
        self.status_pub = self.create_publisher(RobotStatus, "/robot/status", 10)
        self.joint_pub = self.create_publisher(JointState, "/joint_states", qos_profile_sensor_data)
        self.create_service(GetLimits, "/robot/get_limits", self.get_limits, callback_group=self.group)
        self.create_service(SetParameter, "/robot/set_parameter", self.set_parameter, callback_group=self.group)
        self.create_service(SetTeachMode, "/driver/set_teach_mode", self.set_teach, callback_group=self.group)
        self.server = ActionServer(
            self, ExecuteStep, "/robot/execute_step", self.execute,
            goal_callback=self.accept, cancel_callback=lambda _: CancelResponse.ACCEPT,
            callback_group=self.group,
        )
        self.create_timer(0.05, self.publish_status, callback_group=self.group)
        self.get_logger().info("模拟驱动已启动，未连接真实机械臂")

    def accept(self, request):
        try:
            point_from_message(request.point)
            finite_number(request.speed_scale, "速度倍率", 0.1, 3)
        except (TypeError, ValueError):
            return GoalResponse.REJECT
        with self.lock:
            if self.busy or self.robot.snapshot()["teaching"]:
                return GoalResponse.REJECT
            self.busy = True
            return GoalResponse.ACCEPT

    def execute(self, goal_handle):
        control = RunControl()
        with self.lock:
            self.goal_handle = goal_handle
            self.control = control
        result = ExecuteStep.Result()
        try:
            self.robot.execute(point_from_message(goal_handle.request.point), goal_handle.request.speed_scale, control)
            with self.lock:
                if goal_handle.is_cancel_requested:
                    goal_handle.canceled()
                    result.message = "单点动作已取消"
                else:
                    goal_handle.succeed()
                    result.success = True
                    result.message = "模拟单点动作完成"
        except RunInterrupted:
            with self.lock:
                if goal_handle.is_cancel_requested:
                    goal_handle.canceled()
                else:
                    goal_handle.abort()
            result.message = "单点动作已终止"
        except Exception as exc:
            with self.lock:
                goal_handle.abort()
            result.message = str(exc)
        finally:
            with self.lock:
                self.goal_handle = None
                self.control = None
                self.busy = False
        return result

    def publish_status(self):
        stamp = self.get_clock().now().to_msg()
        state = self.robot.snapshot()
        self.status_pub.publish(RobotStatus(stamp=stamp, **state))
        self.joint_pub.publish(JointState(
            header=Header(stamp=stamp),
            name=[f"joint_{index}" for index in range(1, 7)],
            position=[math.radians(value) for value in state["joints_deg"]],
        ))
        with self.lock:
            if self.goal_handle and self.goal_handle.is_active:
                if self.goal_handle.is_cancel_requested and not self.control.terminal:
                    self.control.command("cancel")
                else:
                    self.goal_handle.publish_feedback(ExecuteStep.Feedback(joints_deg=state["joints_deg"]))

    def get_limits(self, request, response):
        response.lower_deg = [float(value[0]) for value in JOINT_LIMITS]
        response.upper_deg = [float(value[1]) for value in JOINT_LIMITS]
        response.source = "software"
        return response

    def set_parameter(self, request, response):
        try:
            node = int(request.node)
            name = request.name.strip().upper()
            value = finite_number(request.value, "参数值", -1_000_000.0, 1_000_000.0)
            if not 0 <= node <= 7:
                raise ValueError("节点必须为 0～7，0 表示全部节点")
            if name not in self.parameter_names:
                raise ValueError("参数名必须为 ACC、SPEED、CURRENT、KP、KI、KD 或 KV")
            targets = range(1, 8) if node == 0 else (node,)
            with self.lock:
                for target in targets:
                    self.parameters[target][name] = value
            scope = "全部节点" if node == 0 else f"节点 {node}"
            response.success = True
            response.message = f"{scope}参数 {name} 已设置为 {value:g}"
        except (TypeError, ValueError) as exc:
            response.message = str(exc)
        return response

    def set_teach(self, request, response):
        try:
            with self.lock:
                if self.busy:
                    raise ValueError("动作执行期间不能切换示教模式")
                self.robot.set_teach(request.enabled)
            response.success = True
            response.message = "示教模式已更新"
        except ValueError as exc:
            response.message = str(exc)
        return response

    def prepare_shutdown(self):
        with self.lock:
            if self.control and not self.control.terminal:
                self.control.command("stop")


def main(args=None):
    spin_node(DriverNode, args)
