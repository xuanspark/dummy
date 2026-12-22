"""软件模拟器：不连接串口，不能作为真实机械臂性能证据。"""

import math
import threading
import time

from .models import HOME_JOINTS, motion_command


class SimulatedRobot:
    def __init__(self, step_seconds=0.1):
        self.lock = threading.RLock()
        self.step_seconds = step_seconds
        self.joints = list(HOME_JOINTS)
        self.hand_percent = 0.0
        self.teaching = False
        self.teach_mode = "OFF"
        self.sample_seq = 0
        self.enabled = True
        self.active = False
        self.commands = []

    def snapshot(self):
        with self.lock:
            return {
                "simulation": True,
                "connected": True,
                "enabled": self.enabled,
                "homed": True,
                "teaching": self.teaching,
                "teach_mode": self.teach_mode,
                "teach_point_supported": True,
                "active": self.active,
                "joints_deg": list(self.joints),
                "hand_percent": self.hand_percent,
            }

    def teach_point(self):
        with self.lock:
            if not self.teaching or self.active:
                raise ValueError("请先进入示教")
            self.sample_seq += 1
            return {**self.snapshot(), "sample_seq": self.sample_seq,
                    "sample_ms": time.monotonic_ns() // 1000000,
                    "hand_valid": self.hand_percent is not None and 0 <= self.hand_percent <= 100}

    def set_teach(self, enabled, mode=None):
        with self.lock:
            target = mode or ("DRAG" if enabled else "OFF")
            if target not in ("DRAG", "EDIT", "OFF") or enabled != (target != "OFF"):
                raise ValueError("示教模式无效")
            if self.active:
                raise ValueError("运动中不能切换示教模式")
            if target == self.teach_mode:
                return
            if enabled and self.teach_mode != "DRAG" and not self.enabled:
                raise ValueError("进入示教前必须已使能")
            if enabled and self.teach_mode != "DRAG" and (len(self.joints) != 6 or any(
                    not math.isfinite(a) or abs(a - b) > 0.5 for a, b in zip(self.joints, HOME_JOINTS))):
                raise ValueError("请先回 HOME")
            self.commands.append("!TEACH_" + (mode or ("ON" if enabled else "OFF")))
            self.teach_mode = target
            self.teaching = enabled
            self.enabled = target != "DRAG"

    def jog(self, point):
        point.validate()
        with self.lock:
            if self.teaching or not self.enabled:
                raise ValueError("设备未就绪，不能执行滑动条运动")
            self.joints = list(point.joints_deg)
            if point.hand_action != "none":
                self.hand_percent = float(100 if point.hand_action == "open" else 0 if point.hand_action == "close" else point.hand_percent)
            self.commands.append(motion_command(point, 1.0))
        return {"accepted": True, "message": "滑动条运动命令已发送，可继续调整"}

    def execute(self, point, speed_scale, control):
        with self.lock:
            if self.active or self.teaching or not self.enabled:
                raise ValueError("设备忙碌或处于示教失能状态，不能执行运动")
            self.active = True
            start = list(self.joints)
            self.commands.append(motion_command(point, speed_scale))
        try:
            started = time.monotonic()
            while True:
                control.check()
                ratio = min(1.0, (time.monotonic() - started) / max(self.step_seconds, 0.001))
                with self.lock:
                    self.joints = [a + (b - a) * ratio for a, b in zip(start, point.joints_deg)]
                if ratio >= 1:
                    break
                time.sleep(0.005)
            control.check()
            with self.lock:
                if point.hand_action != "none":
                    target = 100 if point.hand_action == "open" else 0 if point.hand_action == "close" else round(point.hand_percent)
                    # 与真实设备一致，按整数百分比比较最新反馈，不修改已保存点位。
                    if self.hand_percent is None or round(self.hand_percent) != target:
                        command = {"open": "!HD_O", "close": "!HD_C", "percent": f"!HD_POS {target:.0f}"}[point.hand_action]
                        self.commands.append(command)
                        self.hand_percent = float(target)
        finally:
            with self.lock:
                self.active = False
