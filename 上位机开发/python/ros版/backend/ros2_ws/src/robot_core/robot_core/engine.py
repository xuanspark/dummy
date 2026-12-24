"""顺序点位调度；暂停在动作边界生效，停止与取消可打断模拟动作。"""

from dataclasses import replace
import threading
import time


class RunInterrupted(RuntimeError):
    def __init__(self, state):
        self.state = state
        super().__init__("任务已取消" if state == "canceled" else "任务已停止")


class RunControl:
    def __init__(self):
        self.condition = threading.Condition()
        self.paused = False
        self.terminal = None

    def command(self, command):
        with self.condition:
            if self.terminal:
                raise ValueError("任务已终止，不能恢复")
            if command == "pause":
                self.paused = True
            elif command == "resume":
                self.paused = False
            elif command in ("stop", "cancel"):
                self.terminal = "stopped" if command == "stop" else "canceled"
            else:
                raise ValueError("仅支持暂停、恢复、停止或取消")
            self.condition.notify_all()

    def check(self):
        with self.condition:
            if self.terminal:
                raise RunInterrupted(self.terminal)

    def wait(self, seconds=0.0, on_pause=None, on_resume=None):
        remaining = seconds
        announced = False
        with self.condition:
            while True:
                self.check()
                if self.paused:
                    if not announced and on_pause:
                        on_pause()
                    announced = True
                    self.condition.wait(0.05)
                    continue
                if announced and on_resume:
                    on_resume()
                    announced = False
                if remaining <= 0:
                    return
                started = time.monotonic()
                self.condition.wait(min(remaining, 0.02))
                remaining -= time.monotonic() - started


def run_program(device, points, control, emit, loops=1, speed_scale=1.0, start_index=0, program_speed=None):
    """设备接口由本地模拟器或 ROS 2 单步 Action 客户端实现。"""
    from .models import validate_program

    validate_program(points, loops, speed_scale, start_index, program_speed)
    completed = 0
    started = time.monotonic()
    current_index = start_index
    current_loop = 1

    def report(state, message=""):
        emit({
            "state": state,
            "point_index": current_index,
            "loop_index": current_loop,
            "completed_points": completed,
            "elapsed_ms": int((time.monotonic() - started) * 1000),
            "message": message,
        })

    try:
        for current_loop in range(1, loops + 1):
            # 每轮均执行从起始点到末尾的片段。
            for current_index in range(start_index, len(points)):
                control.wait(on_pause=lambda: report("paused", "已在动作边界暂停"))
                report("running", "正在执行点位")
                point = replace(points[current_index], speed=program_speed) \
                    if program_speed is not None and program_speed > 0 else points[current_index]
                device.execute(point, speed_scale, control)
                report("dwelling", "正在执行点位停留")
                control.wait(
                    points[current_index].dwell_ms / 1000,
                    on_pause=lambda: report("paused", "停留计时已暂停"),
                    on_resume=lambda: report("dwelling", "继续点位停留"),
                )
                completed += 1
        control.check()
        report("succeeded", "程序执行完成")
        return "succeeded", completed, "程序执行完成"
    except RunInterrupted as exc:
        report(exc.state, str(exc))
        return exc.state, completed, str(exc)
    except Exception as exc:
        report("failed", str(exc))
        return "failed", completed, str(exc)
