"""软件模拟器：不连接串口，不能作为真实机械臂性能证据。"""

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
                "active": self.active,
                "joints_deg": list(self.joints),
                "hand_percent": self.hand_percent,
            }

    def set_teach(self, enabled):
        with self.lock:
            if self.active:
                raise ValueError("运动中不能切换示教模式")
            if enabled == self.teaching:
                return
            if enabled and not self.enabled:
                raise ValueError("进入示教前必须已使能")
            self.commands.append("!TEACH_ON" if enabled else "!TEACH_OFF")
            self.teaching = enabled
            self.enabled = not enabled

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
                if point.hand_action == "open":
                    self.commands.append("!HD_O")
                    self.hand_percent = 100.0
                elif point.hand_action == "close":
                    self.commands.append("!HD_C")
                    self.hand_percent = 0.0
                elif point.hand_action == "percent":
                    self.commands.append(f"!HD_POS {point.hand_percent:.4f}")
                    self.hand_percent = point.hand_percent
        finally:
            with self.lock:
                self.active = False
