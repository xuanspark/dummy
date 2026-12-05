"""设备边界、互斥和运动控制的替身测试；结果仅代表软件逻辑。"""

import threading
import time
from types import SimpleNamespace

import pytest

from robot_link.device import SerialRobot, parse_diagnostics, validate_command


class FakeLink:
    error = None

    def __init__(self, *args):
        self.commands = []
        self.pending = {}
        self.closed = False
        self.hand_online = True

    def request(self, command, timeout=8):
        self.commands.append(command)
        if command == "#GETJPOS":
            lines = ["GetJPos OK 0 0 90 0 0 0 H:0"]
        elif command == "#STATUS":
            online = "OL" if self.hand_online else "NL"
            lines = ["Status OK STATE:NORMAL HAND_CAL:1 CLOSED:0 OPENED:-200", "FW:1.6.4", "FAULT:none", "ENABLED:1 HOMED:1 ACTIVE:0 QUEUE:0", f"HD[7] {online} age=2ms angle=-100", "Status End"]
        else:
            lines = ["Command OK"]
        return {"lines": lines}

    def begin(self, command):
        self.commands.append(command)
        item = {"id": len(self.commands), "done": threading.Event()}
        self.pending[item["id"]] = item
        return item

    def finish(self, item, timeout=0):
        self.discard(item)

    def discard(self, item):
        self.pending.pop(item["id"], None)

    def close(self):
        self.closed = True


@pytest.fixture
def robot(tmp_path):
    value = SerialRobot(tmp_path, link_factory=FakeLink)
    value.connect("memory")
    # 此测试由用例主动触发状态查询，避免轮询干扰顺序断言。
    value.stop_event.set()
    value.worker.join(1)
    yield value
    value.close()


@pytest.mark.parametrize("command", ["#ONLINE 1.2", "#ONLINE 1 ACC", "#GETPID 1 ACC", "#GETLIMIT all ACC", "#SETLIMIT 1 SPEED 31", "#SETLIMIT 1 CURRENT 4", "#SETPID 1 KP 1.5", "!HD_POS nan", "!RGB_MODE 12", "!HOME\n!START", "#REBOOT -1"])
def test_invalid_commands_rejected_before_send(robot, command):
    before = list(robot.link.commands)
    with pytest.raises(ValueError):
        robot.command(command)
    assert robot.link.commands == before


def test_connection_only_queries_and_offline_hand_has_no_percent(robot):
    assert robot.link.commands == ["#GETJPOS", "#STATUS"]
    assert robot.snapshot()["hand_percent"] == 50
    robot.link.hand_online = False
    assert robot.refresh()["hand_percent"] is None


def test_motion_mutex_still_allows_emergency_stop(robot):
    robot.operation_lock.acquire()
    try:
        with pytest.raises(ValueError):
            robot.command("!HOME")
        assert "!HOME" not in robot.link.commands
        robot.command("!STOP")
        assert "!STOP" in robot.link.commands
        assert robot.snapshot()["requires_review"]
    finally:
        robot.operation_lock.release()


def test_hand_percent_requires_reference(robot):
    with pytest.raises(ValueError):
        robot.command("!HD_POS 50")
    robot.command("!HD_O")
    robot.command("!HD_POS 50")
    assert robot.snapshot()["hand_reference"]


def test_cancel_racing_completed_motion_still_requests_stop(robot):
    class Control:
        terminal = "canceled"
        paused = False

        def check(self):
            if self.terminal:
                raise RuntimeError("canceled")

    control = Control()
    control.terminal = None
    original = robot.link.begin

    def begin(command):
        item = original(command)
        item["done"].set()
        control.terminal = "canceled"
        return item

    robot.link.begin = begin
    with pytest.raises(RuntimeError):
        robot._motion("&0,0,90,0,0,0,5", control)
    assert "!STOP" in robot.link.commands
    assert not robot.link.pending


def test_pause_resume_reaches_device(robot):
    control = SimpleNamespace(terminal=None, paused=True, check=lambda: None)
    failure = []

    def run():
        try:
            robot._motion("&0,0,90,0,0,0,5", control)
        except Exception as error:
            failure.append(error)

    thread = threading.Thread(target=run)
    thread.start()
    deadline = time.monotonic() + 2
    while "!PAUSE" not in robot.link.commands and time.monotonic() < deadline:
        time.sleep(0.01)
    assert "!PAUSE" in robot.link.commands
    control.paused = False
    while "!RESUME" not in robot.link.commands and time.monotonic() < deadline:
        time.sleep(0.01)
    assert "!RESUME" in robot.link.commands
    next(iter(robot.link.pending.values()))["done"].set()
    thread.join(1)
    assert not thread.is_alive()
    assert not failure
    assert not robot.link.pending


def test_diagnostics_preserve_offline_node_and_fault_fields():
    result = parse_diagnostics([
        "J[1] OL age=12ms angle=2.00 finished=1 stalled=0",
        "HD[7] NL age=4294967295ms angle=-194.22 finished=1 stalled=1",
        "FAULT:hand_feedback_timeout NODE:7 AGE_MS:10343 ERROR_DEG:194.22 FINISHED:1 STALLED:1",
    ])
    assert result["nodes"][0]["online"]
    assert result["nodes"][1] == {
        "id": 7, "online": False, "age_ms": None, "angle_deg": -194.22,
        "finished": True, "stalled": True,
    }
    assert result["fault_detail"]["node"] == "7"
    assert result["fault_detail"]["age_ms"] == "10343"


def test_waiting_operation_visible_during_blocking_command(robot):
    original = robot.link.request
    started, release = threading.Event(), threading.Event()
    errors = []

    def request(command, timeout=8):
        if command == "!HOME":
            started.set()
            assert release.wait(2)
        return original(command, timeout)

    robot.link.request = request
    def run():
        try:
            robot.command("!HOME")
        except Exception as error:
            errors.append(error)
    thread = threading.Thread(target=run)
    thread.start()
    try:
        assert started.wait(1)
        operation = robot.snapshot()["operation"]
        assert operation["command"] == "!HOME"
        assert operation["state"] == "waiting"
        assert operation["elapsed_s"] >= 0
        assert "started_monotonic" not in operation
    finally:
        release.set()
        thread.join(2)
    assert not errors
    assert robot.snapshot()["operation"]["state"] == "succeeded"


def test_failed_control_retains_error_and_requires_review(robot):
    original = robot.link.request
    def request(command, timeout=8):
        if command == "!HOME":
            raise ValueError("Home Error: node_safety_latched node=7")
        return original(command, timeout)
    robot.link.request = request
    with pytest.raises(ValueError):
        robot.command("!HOME")
    state = robot.snapshot()
    assert state["requires_review"]
    assert state["operation"]["state"] == "failed"
    assert "node=7" in state["operation"]["error"]
    assert not robot.pending_operations


def test_replay_rejects_offline_hand_before_sending_motion(robot):
    robot.link.hand_online = False
    point = SimpleNamespace(hand_action="none")
    before = robot.link.commands.count("&0,0,90,0,0,0,5")
    with pytest.raises(ValueError, match="设备未就绪"):
        robot.execute(point, 1, None)
    assert robot.link.commands.count("&0,0,90,0,0,0,5") == before
