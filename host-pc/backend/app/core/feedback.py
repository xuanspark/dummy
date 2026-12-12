"""普通版单串口采样，采样次数与页面数量无关。"""

import time

from robot_link import SerialRobot


class FeedbackRobot(SerialRobot):
    def __init__(self, folder, *, notify=None, **kwargs):
        self.notify = notify
        super().__init__(folder, **kwargs)

    def refresh(self):
        result = super().refresh()
        if self.notify:
            self.notify()
        return result

    def _period(self):
        with self.lock:
            state = self.current
            if not self.link or state.get("last_error") or state["fault"] != "none":
                return 0.4
            if state["active"] or state["teaching"] or self.pending_operations:
                return 0.1
            return 0.2 if state["enabled"] else 0.5

    def _poll(self):
        # 以查询开始时间计周期；慢响应不补发积压查询，给控制指令留出空隙。
        delay = 0.4
        while not self.stop_event.wait(delay):
            delay = 0.4
            if not self.link:
                continue
            started = time.monotonic()
            try:
                self.refresh()
            except Exception as exc:
                with self.lock:
                    self.current["last_error"] = str(exc)
                continue
            delay = max(0.025, self._period() - (time.monotonic() - started))
