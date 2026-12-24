"""程序调度节点：单程序独占、逐点 Action、状态发布与控制服务。"""

import threading
import time

from action_msgs.msg import GoalStatus
from rclpy.action import ActionClient, ActionServer, CancelResponse, GoalResponse
from rclpy.callback_groups import ReentrantCallbackGroup
from rclpy.node import Node

from robot_core.engine import RunControl, RunInterrupted, run_program
from robot_core.models import validate_program
from robot_interfaces.action import ExecuteProgram, ExecuteStep
from robot_interfaces.msg import TaskStatus
from robot_interfaces.srv import ControlTask, SetTeachMode

from .common import await_future, point_from_message, point_to_message, spin_node


class RosStepDevice:
    def __init__(self, node, emit):
        self.node = node
        self.emit = emit

    def execute(self, point, speed_scale, control):
        client = self.node.step_client
        if not client.wait_for_server(timeout_sec=2):
            raise TimeoutError("驱动 Action 不可用")
        goal = ExecuteStep.Goal(
            point=point_to_message(point), speed_scale=float(speed_scale), task_id=self.node.active_id,
        )
        # 等待驱动时也可能收到暂停。最后一次检查与派发必须和控制请求互斥。
        with control.condition:
            control.wait(
                on_pause=lambda: self.emit({"state": "paused", "message": "已在点位派发前暂停"}),
                on_resume=lambda: self.emit({"state": "running", "message": "继续执行点位"}),
            )
            future = client.send_goal_async(goal)
        try:
            handle = await_future(future)
        except TimeoutError:
            # 接收应答迟到时仍取消，禁止自动重发可能已执行的动作。
            future.add_done_callback(lambda done: done.result().cancel_goal_async() if done.result().accepted else None)
            self.node.faulted = True
            raise
        if not handle.accepted:
            raise ValueError("驱动拒绝单点动作")
        result_future = handle.get_result_async()
        completed = threading.Event()
        result_future.add_done_callback(lambda _: completed.set())
        deadline = time.monotonic() + 190
        while not completed.wait(0.02):
            try:
                control.check()
            except RunInterrupted:
                handle.cancel_goal_async()
                if not completed.wait(5):
                    self.node.faulted = True
                    raise TimeoutError("驱动取消未确认，调度已锁定，需核对后重启")
                raise
            if time.monotonic() > deadline:
                handle.cancel_goal_async()
                self.node.faulted = True
                raise TimeoutError("单点执行超时，调度已锁定，不能自动重发")
        result = result_future.result()
        control.check()
        if result.status != GoalStatus.STATUS_SUCCEEDED or not result.result.success:
            raise ValueError(result.result.message or "驱动执行失败")


class TaskManagerNode(Node):
    def __init__(self, context=None):
        super().__init__("task_manager", context=context)
        self.lock = threading.RLock()
        self.busy = False
        self.faulted = False
        self.goal_handle = None
        self.control = None
        self.active_id = None
        self.last_event = {"task_id": "", "state": "idle", "message": "调度节点已就绪"}
        self.group = ReentrantCallbackGroup()
        self.publisher = self.create_publisher(TaskStatus, "/task/status", 10)
        self.step_client = ActionClient(self, ExecuteStep, "/robot/execute_step", callback_group=self.group)
        self.teach_client = self.create_client(SetTeachMode, "/driver/set_teach_mode", callback_group=self.group)
        self.step_control_client = self.create_client(ControlTask, "/driver/control_step", callback_group=self.group)
        self.server = ActionServer(
            self, ExecuteProgram, "/task/execute_program", self.execute,
            goal_callback=self.accept, cancel_callback=lambda _: CancelResponse.ACCEPT,
            callback_group=self.group,
        )
        self.create_service(ControlTask, "/task/control", self.control_task, callback_group=self.group)
        self.create_service(SetTeachMode, "/robot/set_teach_mode", self.set_teach, callback_group=self.group)
        self.create_timer(0.02, self.observe_cancel, callback_group=self.group)
        self.create_timer(0.5, self.publish_heartbeat, callback_group=self.group)

    def accept(self, request):
        try:
            points = [point_from_message(point) for point in request.points]
            program_speed = request.program_speed if request.program_speed > 0 else None
            validate_program(points, request.loops, request.speed_scale, request.start_index, program_speed)
            if not request.task_id or len(request.task_id) > 64:
                return GoalResponse.REJECT
        except (TypeError, ValueError):
            return GoalResponse.REJECT
        with self.lock:
            if self.busy or self.faulted:
                return GoalResponse.REJECT
            self.busy = True
            self.control = RunControl()
            self.active_id = request.task_id
            return GoalResponse.ACCEPT

    def execute(self, handle):
        with self.lock:
            self.goal_handle = handle
            control = self.control

        started = time.monotonic()

        def emit(event):
            if "point_index" not in event:
                # 派发等待沿用当前点位与循环进度，不计为新的动作。
                event = {
                    **{key: self.last_event[key] for key in ("point_index", "loop_index", "completed_points")},
                    "elapsed_ms": int((time.monotonic() - started) * 1000), **event,
                }
            self.last_event = {"task_id": handle.request.task_id, **event}
            self.publisher.publish(TaskStatus(
                stamp=self.get_clock().now().to_msg(), task_id=handle.request.task_id, **event,
            ))
            handle.publish_feedback(ExecuteProgram.Feedback(**event))

        try:
            request = handle.request
            program_speed = request.program_speed if request.program_speed > 0 else None
            state, completed, message = run_program(
                RosStepDevice(self, emit), [point_from_message(point) for point in request.points], control, emit,
                request.loops, request.speed_scale, request.start_index, program_speed,
            )
            if handle.is_cancel_requested:
                handle.canceled()
                state = "canceled"
            elif state == "succeeded":
                handle.succeed()
            else:
                handle.abort()
            self.last_event = {
                **self.last_event, "state": state,
                "completed_points": completed, "message": message,
            }
            self.publish_heartbeat()
            return ExecuteProgram.Result(state=state, completed_points=completed, message=message)
        finally:
            with self.lock:
                self.busy = False
                self.goal_handle = None
                self.control = None
                self.active_id = None

    def publish_heartbeat(self):
        self.publisher.publish(TaskStatus(stamp=self.get_clock().now().to_msg(), **self.last_event))

    def observe_cancel(self):
        with self.lock:
            if self.goal_handle and self.goal_handle.is_cancel_requested and self.control is not None and not self.control.terminal:
                self.control.command("cancel")

    def control_task(self, request, response):
        with self.lock:
            if request.task_id != self.active_id or self.control is None:
                response.message = "任务未运行或编号不匹配"
                return response
            try:
                if request.command == "cancel":
                    raise ValueError("ROS 2 取消请使用 Action 取消接口")
                self.control.command(request.command)
                # 单点结束后驱动会释放控制对象，转发暂停会让主控停在 PAUSED。
                # 任务只在完整点位之间或停留期间暂停，停止仍需通知正在动作的驱动。
                if request.command in ("pause", "resume"):
                    response.accepted = True
                    response.message = ("已请求暂停，当前点位及手爪动作完成后暂停"
                                        if request.command == "pause" else "调度器已接收继续请求")
                    return response
            except ValueError as exc:
                response.message = str(exc)
                return response
        try:
            if not self.step_control_client.wait_for_service(timeout_sec=2):
                raise TimeoutError("驱动控制服务不可用，不能确认运动控制状态")
            result = await_future(self.step_control_client.call_async(request), 8)
            if not result.accepted:
                raise ValueError(result.message)
            response.accepted = True
            response.message = "调度器与驱动已接收控制，以后续状态为准"
        except (TimeoutError, ValueError) as exc:
            self.faulted = True
            with self.lock:
                if self.control and not self.control.terminal:
                    self.control.command("stop")
            response.message = str(exc)
        return response

    def set_teach(self, request, response):
        with self.lock:
            if self.busy or self.faulted:
                response.message = "任务运行或调度故障期间不能切换示教模式"
                return response
            self.busy = True
        try:
            if not self.teach_client.wait_for_service(timeout_sec=2):
                raise TimeoutError("驱动示教服务不可用")
            return await_future(self.teach_client.call_async(request))
        except TimeoutError as exc:
            self.faulted = True
            response.message = str(exc)
            return response
        finally:
            with self.lock:
                self.busy = False

    def prepare_shutdown(self):
        with self.lock:
            if self.control and not self.control.terminal:
                self.control.command("stop")


def main(args=None):
    spin_node(TaskManagerNode, args)
