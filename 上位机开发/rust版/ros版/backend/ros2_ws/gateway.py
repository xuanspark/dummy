"""Rust 上位机专属的 ROS 2 适配节点，仅保存尚未取走的动作反馈。"""

from collections import deque
import json
import threading
import time

import rclpy
from action_msgs.msg import GoalStatus
from rclpy.action import ActionClient
from rclpy.callback_groups import ReentrantCallbackGroup
from rclpy.context import Context
from rclpy.executors import MultiThreadedExecutor
from rclpy.node import Node

from robot_core.models import Point, validate_program
from robot_interfaces.action import ExecuteProgram
from robot_interfaces.msg import RobotStatus, TaskStatus
from robot_interfaces.srv import ControlTask, SetTeachMode, DeviceCommand
from robot_nodes.common import await_future, point_to_message
from robot_link.readiness import require_task_ready

TERMINAL_STATES = {"succeeded", "failed", "canceled", "stopped", "interrupted"}


class RosRuntime(Node):
    mode = "ros2_rust"

    def __init__(self):
        self.owned_context = Context()
        rclpy.init(context=self.owned_context)
        super().__init__("rust_adapter", context=self.owned_context)
        self.events = deque(maxlen=4096)
        self.event_seq = 0
        self.last_client = 0.0
        self.lock = threading.RLock()
        self.latest = {}
        self.last_status = 0.0
        self.last_task_status = 0.0
        self.active_id = None
        self.program_handle = None
        self.result_future = None
        self.sent_at = 0.0
        self.faulted = False
        self.group = ReentrantCallbackGroup()
        self.client = ActionClient(self, ExecuteProgram, "/task/execute_program", callback_group=self.group)
        self.control_client = self.create_client(ControlTask, "/task/control", callback_group=self.group)
        self.teach_client = self.create_client(SetTeachMode, "/robot/set_teach_mode", callback_group=self.group)
        self.device_client = self.create_client(DeviceCommand, "/driver/device", callback_group=self.group)
        self.create_subscription(RobotStatus, "/robot/status", self.receive_status, 10, callback_group=self.group)
        self.create_subscription(TaskStatus, "/task/status", self.receive_task_status, 10, callback_group=self.group)
        self.create_timer(0.5, self.watchdog, callback_group=self.group)
        from robot_nodes.driver import DriverNode
        from robot_nodes.task_manager import TaskManagerNode
        self.embedded_nodes = [
            DriverNode(context=self.owned_context),
            TaskManagerNode(context=self.owned_context),
        ]
        self.ros_executor = MultiThreadedExecutor(num_threads=8, context=self.owned_context)
        self.ros_executor.add_node(self)
        for node in self.embedded_nodes:
            self.ros_executor.add_node(node)
        self.thread = threading.Thread(target=self.ros_executor.spin, daemon=True, name="ros-gateway")
        self.thread.start()

    def receive_status(self, message):
        details = json.loads(message.device_json) if message.device_json else {}
        with self.lock:
            self.latest = {
                "simulation": message.simulation,
                "connected": message.connected,
                "enabled": message.enabled,
                "homed": message.homed,
                "teaching": message.teaching,
                "active": message.active,
                "joints_deg": list(message.joints_deg),
                "hand_percent": message.hand_percent,
                **details,
            }
            self.last_status = time.monotonic()

    def device_operation(self, operation, payload):
        with self.lock:
            if (self.active_id or self.faulted) and operation in {"connect", "disconnect", "command"}:
                command = payload.get("command", "")
                if operation != "command" or not (command == "!STOP" or command.startswith(("#STATUS", "#GET", "#ONLINE"))):
                    raise ValueError("程序运行中请使用任务控制，不允许插入设备操作")
        if operation == "connect":
            ports = self.device_operation("ports", {})["ports"]
            if not any(item["device"] == payload.get("port") and item["available"] for item in ports):
                raise ValueError("请从已识别的端口列表中选择")
        if not self.device_client.wait_for_service(timeout_sec=2):
            raise TimeoutError("ROS 2 设备驱动服务不可用")
        response = await_future(self.device_client.call_async(DeviceCommand.Request(
            operation=operation, payload_json=json.dumps(payload, ensure_ascii=False))), 100)
        if not response.success:
            raise ValueError(response.message)
        return json.loads(response.result_json)

    def status(self):
        with self.lock:
            age = time.monotonic() - self.last_status
            ros_age_ms = int(age * 1000) if self.last_status else None
            has_device_age = "status_age_ms" in self.latest
            device_age_ms = self.latest.get("status_age_ms")
            # 串口数据年龄和ROS消息年龄分别记录，不能用持续发布的旧快照冒充设备新数据。
            if has_device_age:
                status_age_ms = (
                    device_age_ms + ros_age_ms
                    if device_age_ms is not None and ros_age_ms is not None else None
                )
            else:
                status_age_ms = ros_age_ms
            device_fresh = not has_device_age or (
                status_age_ms is not None and status_age_ms < 3000
            )
            return {
                **self.latest,
                "connected": bool(self.latest.get("connected")) and age < 2 and device_fresh,
                "runtime": self.mode,
                "active_task_id": self.active_id,
                "status_age_ms": status_age_ms,
                "ros_status_age_ms": ros_age_ms,
                "requires_review": self.faulted or self.latest.get("requires_review", False),
            }

    def receive_task_status(self, message):
        with self.lock:
            if message.task_id == self.active_id:
                self.last_task_status = time.monotonic()

    def set_teach(self, enabled, mode=None, supported_by_operator=False):
        with self.lock:
            if self.active_id or self.faulted:
                raise ValueError("任务运行或执行结果未核对时不能切换模式")
        if not self.teach_client.wait_for_service(timeout_sec=2):
            raise TimeoutError("ROS 2 示教服务不可用")
        target = mode or ("DRAG" if enabled else "OFF")
        response = await_future(self.teach_client.call_async(SetTeachMode.Request(
            enabled=enabled, mode=mode or "", supported_by_operator=supported_by_operator)))
        if not response.success:
            raise ValueError(response.message)
        deadline = time.monotonic() + 2
        while time.monotonic() < deadline:
            status = self.status()
            if (status["connected"] and status.get("teaching") == enabled
                    and status.get("teach_mode") == target and status.get("enabled") == (target != "DRAG")):
                return status
            time.sleep(0.02)
        raise TimeoutError("示教请求已处理，但尚未获得匹配的设备状态")

    def submit(self, task_id, snapshot):
        points = [Point(**point) for point in snapshot["program"]["points"]]
        options = snapshot["options"]
        validate_program(points, **options)
        if not self.client.wait_for_server(timeout_sec=2):
            raise TimeoutError("ROS 2 调度节点不可用")
        with self.lock:
            state = self.status()
            if self.active_id or self.faulted:
                raise ValueError("已有任务执行或结果未核对，不能提交新任务")
            require_task_ready(state)
            self.active_id = task_id
            self.sent_at = time.monotonic()
            self.last_client = self.sent_at
            self.last_task_status = self.sent_at
            request = ExecuteProgram.Goal(
                task_id=task_id, points=[point_to_message(point) for point in points], **options,
            )
            try:
                future = self.client.send_goal_async(
                    request, feedback_callback=lambda message: self.feedback(task_id, message.feedback),
                )
                future.add_done_callback(lambda result: self.accepted(task_id, result))
            except Exception as exc:
                self.finish(task_id, "failed", str(exc))
            return {"task_id": task_id}

    def event(self, task_id, payload):
        with self.lock:
            if task_id != self.active_id:
                return
            self.event_seq += 1
            self.events.append({"task_id": task_id, "seq": self.event_seq, **payload})

    def task_events(self, task_id, after):
        with self.lock:
            if task_id == self.active_id:
                self.last_client = time.monotonic()
            events = [e for e in self.events if e["task_id"] == task_id and e["seq"] > after]
            return {"events": events, "active": self.active_id == task_id}

    def feedback(self, task_id, message):
        # 最终状态只由 Action Result 确认，避免反馈和取消竞态覆盖结果。
        if message.state in TERMINAL_STATES:
            return
        self.event(task_id, {
            "state": message.state, "point_index": message.point_index,
            "loop_index": message.loop_index, "completed_points": message.completed_points,
            "elapsed_ms": message.elapsed_ms, "message": message.message,
        })

    def accepted(self, task_id, future):
        try:
            handle = future.result()
            if not handle.accepted:
                self.finish(task_id, "failed", "调度节点拒绝任务")
                return
            with self.lock:
                if self.faulted or task_id != self.active_id:
                    handle.cancel_goal_async()
                self.program_handle = handle
                self.result_future = handle.get_result_async()
                self.result_future.add_done_callback(lambda result: self.completed(task_id, result))
        except Exception as exc:
            self.faulted = True
            self.finish(task_id, "interrupted", f"任务接收结果不确定：{exc}")

    def completed(self, task_id, future):
        try:
            response = future.result()
            result = response.result
            if response.status == GoalStatus.STATUS_CANCELED:
                state = "canceled"
            elif response.status == GoalStatus.STATUS_SUCCEEDED and result.state == "succeeded":
                state = "succeeded"
            elif result.state == "stopped":
                state = "stopped"
            else:
                state = "failed"
            self.finish(task_id, state, result.message, result.completed_points)
        except Exception as exc:
            self.faulted = True
            self.finish(task_id, "interrupted", str(exc))

    def finish(self, task_id, state, message, completed=0):
        with self.lock:
            self.event(task_id, {
                "state": state, "message": message, "completed_points": completed,
            })
            if self.active_id == task_id:
                self.active_id = None
                self.program_handle = None
                self.result_future = None

    def control(self, task_id, command):
        with self.lock:
            if task_id != self.active_id or self.program_handle is None:
                raise ValueError("任务尚未被调度节点接收或已经结束")
            handle = self.program_handle
        if command == "cancel":
            response = await_future(handle.cancel_goal_async())
            accepted = bool(response.goals_canceling)
            return {"accepted": accepted, "message": "取消请求已接收" if accepted else "取消被拒绝，需查询任务状态"}
        if not self.control_client.wait_for_service(timeout_sec=2):
            raise TimeoutError("任务控制服务不可用")
        response = await_future(self.control_client.call_async(ControlTask.Request(task_id=task_id, command=command)))
        if not response.accepted:
            raise ValueError(response.message)
        return {"accepted": True, "message": response.message}

    def watchdog(self):
        with self.lock:
            if not self.active_id or self.faulted:
                return
            lost_status = time.monotonic() - self.last_status > 2
            lost_acceptance = self.program_handle is None and time.monotonic() - self.sent_at > 5
            lost_scheduler = self.program_handle is not None and time.monotonic() - self.last_task_status > 3
            lost_client = time.monotonic() - self.last_client > 4
            if lost_status or lost_acceptance or lost_scheduler or lost_client:
                self.faulted = True
                self.event(self.active_id, {
                    "state": "interrupted", "message": "上位机、ROS 2 状态或接收应答超时，执行结果待核对",
                })
                if self.program_handle:
                    self.program_handle.cancel_goal_async()

    def close(self):
        with self.lock:
            handle = self.program_handle
            result = self.result_future
        if handle:
            try:
                await_future(handle.cancel_goal_async(), 2)
                if result:
                    await_future(result, 3)
            except (TimeoutError, RuntimeError):
                pass
        for node in self.embedded_nodes:
            node.prepare_shutdown()
        self.ros_executor.shutdown(timeout_sec=10)
        self.thread.join(timeout=5)
        for node in self.embedded_nodes:
            node.destroy_node()
        self.destroy_node()
        self.owned_context.try_shutdown()
