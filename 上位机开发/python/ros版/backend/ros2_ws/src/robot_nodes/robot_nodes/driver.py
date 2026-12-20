"""串口或显式模拟驱动；设备服务和动作均由驱动节点持有。"""

import math
import json
import os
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
from robot_interfaces.srv import GetLimits, SetParameter, SetTeachMode, DeviceCommand, ControlTask

from .common import point_from_message, spin_node


class DriverNode(Node):
    def __init__(self, context=None):
        super().__init__("robot_driver", context=context)
        mode = self.declare_parameter("mode", os.environ.get("TEACH_DEVICE", "simulation")).value
        if mode == "serial":
            from robot_link import SerialRobot
            self.robot = SerialRobot(os.environ.get("TEACH_SERIAL_LOG", "data/serial"))
        elif mode == "simulation":
            self.robot = SimulatedRobot()
        else:
            raise ValueError("设备模式必须为 serial 或 simulation")
        self.mode = mode
        self.lock = threading.RLock()
        self.busy = False
        self.goal_handle = None
        self.control = None
        self.step_task_id = None
        self.parameters = {node: {} for node in range(1, 8)}
        self.group = ReentrantCallbackGroup()
        self.status_pub = self.create_publisher(RobotStatus, "/robot/status", 10)
        self.joint_pub = self.create_publisher(JointState, "/joint_states", qos_profile_sensor_data)
        self.create_service(GetLimits, "/robot/get_limits", self.get_limits, callback_group=self.group)
        self.create_service(SetParameter, "/robot/set_parameter", self.set_parameter, callback_group=self.group)
        self.create_service(SetTeachMode, "/driver/set_teach_mode", self.set_teach, callback_group=self.group)
        self.create_service(DeviceCommand, "/driver/device", self.device_operation, callback_group=self.group)
        self.create_service(ControlTask, "/driver/control_step", self.control_step, callback_group=self.group)
        self.server = ActionServer(
            self, ExecuteStep, "/robot/execute_step", self.execute,
            goal_callback=self.accept, cancel_callback=lambda _: CancelResponse.ACCEPT,
            callback_group=self.group,
        )
        self.create_timer(0.05, self.publish_status, callback_group=self.group)
        self.get_logger().info("串口驱动已启动，等待显式连接" if mode == "serial" else "模拟驱动已启动，未连接真实机械臂")

    def accept(self, request):
        try:
            point_from_message(request.point)
            finite_number(request.speed_scale, "速度倍率", 0.1, 3)
        except (TypeError, ValueError):
            return GoalResponse.REJECT
        with self.lock:
            state = self.robot.snapshot()
            if self.busy or state["teaching"] or not state["connected"] or not state["enabled"] or state.get("requires_review"):
                return GoalResponse.REJECT
            self.busy = True
            self.step_task_id = request.task_id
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
                    result.message = "单点动作及设备回读完成"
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
                self.step_task_id = None
        return result

    def control_step(self, request, response):
        with self.lock:
            if not self.busy:
                response.accepted = True
                response.message = "驱动当前没有活动单点，控制由调度器处理"
                return response
            if request.task_id != self.step_task_id or self.control is None:
                response.message = "驱动任务编号不匹配或动作尚未开始"
                return response
            try:
                self.control.command(request.command)
                response.accepted = True
                response.message = "驱动已接收控制请求，以设备状态为准"
            except ValueError as exc:
                response.message = str(exc)
        return response

    def publish_status(self):
        stamp = self.get_clock().now().to_msg()
        state = self.robot.snapshot()
        fields = {key: state[key] for key in ("simulation", "connected", "enabled", "homed", "teaching", "active", "joints_deg")}
        # 串口未连接时的默认角度也必须满足ROS浮点数组的严格类型要求。
        fields["joints_deg"] = [float(value) for value in state["joints_deg"]]
        fields["hand_percent"] = float(state.get("hand_percent") or 0)
        self.status_pub.publish(RobotStatus(stamp=stamp, **fields, device_json=json.dumps(state, ensure_ascii=False)))
        self.joint_pub.publish(JointState(
            header=Header(stamp=stamp),
            name=[f"joint_{index}" for index in range(1, 7)],
            position=[math.radians(value) for value in state["joints_deg"]],
        ))
        with self.lock:
            if self.goal_handle and self.goal_handle.is_active:
                if self.goal_handle.is_cancel_requested and self.control is not None and not self.control.terminal:
                    self.control.command("cancel")
                else:
                    self.goal_handle.publish_feedback(ExecuteStep.Feedback(joints_deg=fields["joints_deg"]))

    def get_limits(self, request, response):
        response.lower_deg = [float(value[0]) for value in JOINT_LIMITS]
        response.upper_deg = [float(value[1]) for value in JOINT_LIMITS]
        response.source = "software"
        return response

    def device_operation(self, request, response):
        try:
            payload = json.loads(request.payload_json or "{}")
            if not isinstance(payload, dict):
                raise ValueError("设备参数必须为对象")
            with self.lock:
                if request.operation == "command" and payload.get("command") == "!STOP" and self.control and not self.control.terminal:
                    self.control.command("stop")
                if self.busy and request.operation not in {"ports", "logs"}:
                    command = payload.get("command", "")
                    if request.operation != "command" or not (command == "!STOP" or command.startswith(("#GET", "#STATUS", "#ONLINE"))):
                        raise ValueError("驱动正在执行动作，请使用任务控制")
            if self.mode != "serial" and request.operation == "teach_point":
                result = self.robot.teach_point()
            elif self.mode != "serial" and request.operation == "teach_prepare":
                from robot_link.teaching import check_start
                result = check_start(self.robot.snapshot())
            elif self.mode != "serial":
                if request.operation not in {"ports", "logs"}:
                    raise ValueError("当前为模拟驱动，串口指令未发送")
                result = {"ports": []} if request.operation == "ports" else {"entries": [], "cursor": 0}
            else:
                from robot_link import SerialRobot

                if not isinstance(self.robot, SerialRobot):
                    raise ValueError("当前驱动不支持串口操作")
                result = self.robot.operation(request.operation, payload)
            response.success = True
            response.result_json = json.dumps(result, ensure_ascii=False)
        except Exception as exc:
            response.message = str(exc)
        return response

    def set_parameter(self, request, response):
        try:
            node = int(request.node)
            name = request.name.strip().upper()
            if not 0 <= node <= 7:
                raise ValueError("节点必须为 0～7，0 表示全部节点")
            # 独立模拟节点不依赖串口包。全节点写入先按最严格的节点校验，避免只写入前三轴。
            limits = {"ACC": (1 / 51200, 1000), "SPEED": (0, 30),
                      "CURRENT": (0.001, 2 if 1 <= node <= 3 else 1.2)}
            if name in limits:
                value = finite_number(request.value, name, *limits[name])
                prefix, argument = "#SETLIMIT", repr(value)
            elif name in {"KP", "KI", "KD", "KV"}:
                value = finite_number(request.value, name, 0, 5000)
                if not value.is_integer():
                    raise ValueError("PID 参数必须为整数")
                prefix, argument = "#SETPID", str(int(value))
            else:
                raise ValueError("参数名必须为 ACC、SPEED、CURRENT、KP、KI、KD 或 KV")
            targets = range(1, 8) if node == 0 else (node,)
            with self.lock:
                if self.busy:
                    raise ValueError("运动中不能修改参数")
                for target in targets:
                    if self.mode == "serial":
                        from robot_link import SerialRobot

                        if not isinstance(self.robot, SerialRobot):
                            raise ValueError("当前驱动不支持串口参数设置")
                        self.robot.command(f"{prefix} {target} {name} {argument}")
                    else:
                        self.parameters[target][name] = value
            scope = "全部节点" if node == 0 else f"节点 {node}"
            response.success = True
            response.message = f"{scope}参数 {name} 已设置为 {value:g}"
        except (TypeError, ValueError, ConnectionError, TimeoutError) as exc:
            response.message = str(exc)
        return response

    def set_teach(self, request, response):
        try:
            with self.lock:
                if self.busy:
                    raise ValueError("动作执行期间不能切换示教模式")
                if (self.mode == "serial" and request.enabled and request.mode != "EDIT"
                        and not request.supported_by_operator):
                    raise ValueError("请先确认已扶稳机械臂")
                self.robot.set_teach(request.enabled, request.mode or None)
            response.success = True
            response.message = "示教模式已更新"
        except (ValueError, ConnectionError, TimeoutError) as exc:
            response.message = str(exc)
        return response

    def prepare_shutdown(self):
        with self.lock:
            if self.control and not self.control.terminal:
                self.control.command("stop")
        close = getattr(self.robot, "close", None)
        if callable(close):
            close()


def main(args=None):
    spin_node(DriverNode, args)
