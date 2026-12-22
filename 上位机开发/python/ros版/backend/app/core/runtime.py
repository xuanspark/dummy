"""无需 ROS 2 的本地模拟运行器，仅用于软件验证。"""

from concurrent.futures import ThreadPoolExecutor
import threading

from robot_core.engine import RunControl, run_program
from robot_core.models import Point, validate_program
from robot_core.simulator import SimulatedRobot
from robot_link.readiness import require_task_ready


class LocalRuntime:
    mode = "local_simulation"

    def __init__(self, store):
        self.store = store
        self.device = SimulatedRobot()
        self.lock = threading.RLock()
        self.pool = ThreadPoolExecutor(max_workers=1, thread_name_prefix="teach-task")
        self.active_id = None
        self.control_state = None

    def status(self):
        with self.lock:
            return {**self.device.snapshot(), "runtime": self.mode, "active_task_id": self.active_id}

    def jog(self, snapshot):
        point = Point(**snapshot)
        point.validate()
        with self.lock:
            return self.device.jog(point)

    def device_operation(self, operation, payload):
        if operation == "teach_point" and self.mode == "local_simulation":
            return self.device.teach_point()
        if operation == "ports":
            return {"ports": []}
        if operation == "logs":
            return {"entries": [], "cursor": 0}
        raise ValueError("当前为界面测试夹具，未启动 ROS 2 设备驱动")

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
            require_task_ready(self.device.snapshot())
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
