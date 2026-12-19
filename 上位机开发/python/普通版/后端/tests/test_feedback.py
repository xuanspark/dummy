"""验证新样本、重复心跳与失败查询的边界。"""

import pytest

from app.core.feedback import FeedbackRobot


class Link:
    error = None
    broken = False

    def __init__(self, *args):
        pass

    def request(self, command, **kwargs):
        if command == "#GETJPOS":
            return {"lines": ["GetJPos OK 0.1 0 90 0 0 0 HAND_VALID:0"]}
        if self.broken:
            raise TimeoutError("状态超时")
        return {"lines": ["STATE:NORMAL HAND_PAIR:2 FAULT:none ENABLED:1 HOMED:1 ACTIVE:1 QUEUE:0"]}

    def close(self):
        pass


def test_only_complete_samples_notify(tmp_path):
    updates = []
    robot = FeedbackRobot(tmp_path, link_factory=Link, notify=lambda: updates.append(robot.snapshot()))
    robot.stop_event.set()
    robot.worker.join(1)
    try:
        robot.connect("memory")
        first = robot.snapshot()
        assert robot.snapshot()["sample_seq"] == first["sample_seq"]
        assert robot._period() == 0.1
        robot.link.broken = True
        with pytest.raises(TimeoutError):
            robot.refresh()
        assert len(updates) == 1
        assert robot.snapshot()["sample_ms"] == first["sample_ms"]
        robot.link.broken = False
        robot.refresh()
        assert len(updates) == 2
        assert updates[-1]["sample_seq"] == first["sample_seq"] + 1
    finally:
        robot.close()
