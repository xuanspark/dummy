"""普通版本地运行器。设备驱动可以在此层替换，不依赖 ROS2。"""

from concurrent.futures import ThreadPoolExecutor
import threading

from robot_core.engine import RunControl, run_program
from robot_core.models import Point, validate_program
from robot_core.simulator import SimulatedRobot


class LocalRuntime:
    mode = "local_simulation"

    def __init__(self, store, mode="local_simulation", *, notify=None):
        self.store = store
        self.mode = mode
        if mode == "serial":
            from .feedback import FeedbackRobot
            self.device = FeedbackRobot(store.path.parent / "serial", notify=notify)
        else:
            self.device = SimulatedRobot()
        self.lock = threading.RLock()
        self.pool = ThreadPoolExecutor(max_workers=1, thread_name_prefix="teach-task")
        self.active_id = None
        self.control_state = None

    def status(self):
        with self.lock:
            return {**self.device.snapshot(), "runtime": self.mode, "active_task_id": self.active_id}

    def device_operation(self, operation, payload):
        if operation == "teach_point" and self.mode == "local_simulation":
            return self.device.teach_point()
        if self.mode != "serial":
            if operation == "ports":
                return {"ports": []}
            if operation == "logs":
                return {"entries": [], "cursor": 0}
            raise ValueError("当前为软件模拟，设备指令未发送；请以串口模式启动")
        with self.lock:
            if self.active_id and operation == "command" and payload.get("command") == "!STOP":
                if self.control_state and not self.control_state.terminal:
                    self.control_state.command("stop")
            if self.active_id and operation in {"connect", "disconnect", "command"}:
                command = payload.get("command", "")
                if operation != "command" or not (command == "!STOP" or command.startswith(("#STATUS", "#GET", "#ONLINE"))):
                    raise ValueError("程序执行中请使用任务控制栏，不能插入设备操作")
        from robot_link import SerialRobot

        if not isinstance(self.device, SerialRobot):
            raise ValueError("当前设备不支持串口操作")
        return self.device.operation(operation, payload)

    def set_teach(self, enabled, mode=None):
        with self.lock:
            if self.active_id:
                raise ValueError("任务执行期间不能切换示教模式")
        self.device.set_teach(enabled, mode)
        return self.status()

    def submit(self, snapshot):
        points = [Point(**value) for value in snapshot["program"]["points"]]
        options = snapshot["options"]
        validate_program(points, **options)
        with self.lock:
            if self.active_id:
                raise ValueError("已有任务正在执行，基础版不接受多程序排队")
            if self.device.snapshot()["teaching"]:
                raise ValueError("请先退出示教模式再运行程序")
            state = self.device.snapshot()
            if not state.get("connected") or not state.get("enabled") or state.get("requires_review"):
                raise ValueError("设备尚未连接、使能或有未核对的执行结果")
            task_id = self.store.create_task(snapshot, self.mode)
            self.active_id = task_id
            self.control_state = RunControl()
            self.pool.submit(self._run, task_id, points, options, self.control_state)
            return task_id

    def _run(self, task_id, points, options, control):
        try:
            run_program(self.device, points, control, lambda event: self.store.event(task_id, event), **options)
        finally:
            with self.lock:
                self.active_id = None
                self.control_state = None

    def control(self, task_id, command):
        with self.lock:
            if task_id != self.active_id or self.control_state is None:
                raise ValueError("任务未运行或已经结束")
            self.control_state.command(command)
            return {"accepted": True, "message": "控制请求已接收，以任务状态反馈为准"}

    def close(self):
        with self.lock:
            if self.control_state and not self.control_state.terminal:
                self.control_state.command("cancel")
        self.pool.shutdown(wait=True)
        close = getattr(self.device, "close", None)
        if callable(close):
            close()
