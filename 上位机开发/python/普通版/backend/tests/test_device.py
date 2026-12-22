"""设备边界、互斥和运动控制的替身测试；结果仅代表软件逻辑。"""

import threading
import time
from types import SimpleNamespace

import pytest

from robot_link.device import SerialRobot, failure_requires_review, parse_diagnostics, validate_command


class FakeLink:
    error = None

    def __init__(self, *args):
        self.commands = []
        self.sources = []
        self.pending = {}
        self.closed = False
        self.hand_online = True
        self.hand_raw = -100
        self.hand_field = None
        self.pair = "2"

    def request(self, command, timeout: float = 8, *, source="operation"):
        self.commands.append(command)
        self.sources.append(source)
        if command == "#GETJPOS":
            field = self.hand_field if self.hand_field is not None else f"H:1:{-self.hand_raw / 2:.2f}"
            lines = [f"GetJPos OK 0 0 90 0 0 0 {field}"]
        elif command == "#STATUS":
            online = "OL" if self.hand_online else "NL"
            lines = ["Status OK STATE:NORMAL HAND_CAL:1 CLOSED:0 OPENED:-200", f"FW:1.10.1 HAND_PAIR:{self.pair}", "FAULT:none", "ENABLED:1 HOMED:1 ACTIVE:0 QUEUE:0", *(f"J[{node}] OL age=2ms angle=0" for node in range(1, 7)), f"HD[7] {online} age=2ms angle={self.hand_raw}", "Status End"]
        else:
            lines = ["Command OK"]
        return {"lines": lines}

    def begin(self, command, *, source="operation"):
        self.commands.append(command)
        item = {"id": len(self.commands), "done": threading.Event()}
        self.pending[item["id"]] = item
        return item

    def finish(self, item, timeout: float = 0):
        self.discard(item)

    def discard(self, item):
        self.pending.pop(item["id"], None)

    def close(self):
        self.closed = True

    def logs(self, after=0):
        return {"entries": [], "cursor": after}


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


@pytest.mark.parametrize("error", ["Command Error: bad_args", "Command Error: rest_required", "Command Error: hand_calibration_required"])
def test_explicit_command_rejection_does_not_lock_following_commands(error):
    assert not failure_requires_review(error)


@pytest.mark.parametrize("error", [
    "Started Accepted Q:1；Task Executing；Started Error: task_failed",
    "设备应答超时，结果待核对；未自动重发",
])
def test_accepted_or_uncertain_failure_still_requires_review(error):
    assert failure_requires_review(error)


def test_rejected_device_command_leaves_session_available(robot, monkeypatch):
    original = robot.link.request

    def request(command, **options):
        if command == "!DISABLE":
            raise ValueError("Command Error: bad_args")
        return original(command, **options)

    monkeypatch.setattr(robot.link, "request", request)
    with pytest.raises(ValueError, match="Command Error: bad_args"):
        robot.command("!DISABLE")
    assert not robot.snapshot()["requires_review"]
    robot.command("#STATUS")


@pytest.mark.parametrize("field, expected", [
    ("H:1:49.96", 49.96), ("H:0:49.96", 50.04), ("H:2", 50),
    ("HAND_VALID:0", None), ("H:1:0.00", 0),
    ("H:0:0.00", 100), ("H:0:100.00", 0), ("H:1:100.00", 100),
])
def test_joint_hand_feedback(robot, field, expected):
    robot.link.hand_field = field
    assert robot.refresh()["hand_percent"] == expected
    robot.link.hand_online = False
    assert robot.refresh()["hand_percent"] is None


def test_live_hand_reference_and_timeout(robot, monkeypatch):
    original = robot.link.request
    status = ["HAND_REF:0 HAND_REASON:reference_required"]

    def request(command, **options):
        result = original(command, **options)
        if command == "#STATUS":
            result["lines"][-1:-1] = status
        return result

    monkeypatch.setattr(robot.link, "request", request)
    robot.link.hand_raw = -0.68
    robot.link.hand_field = "HAND_VALID:0 HAND_REASON:reference_required J7_RAW:-0.68"
    sample = robot.refresh()
    assert sample["hand_feedback_reason"] == "reference_required"
    assert sample["hand_raw_deg"] == -0.68 and sample["hand_percent"] is None
    assert not sample["hand_reference"]
    status[:] = ["HAND_REF:1 HAND_REASON:none"]
    robot.link.hand_field = "H:0:99.58"
    sample = robot.refresh()
    assert sample["hand_reference"] and sample["hand_percent"] == 0.42
    status[:] = ["HAND_REF:1 HAND_REASON:timeout", "GRIP HAND_VALID:0"]
    robot.link.hand_raw = "NA"
    sample = robot.refresh()
    assert sample["hand_percent"] is None and sample["hand_raw_deg"] is None
    assert not sample["hand_reference"] and sample["hand_feedback_reason"] == "timeout"
    assert set(robot.link.commands) == {"#GETJPOS", "#STATUS"}


@pytest.mark.parametrize("command, feedback, allowed", [
    ("!START", "HAND_REF:1 HAND_REASON:none", True),
    ("!START", "HAND_REF:0 HAND_REASON:reference_required", False),
    ("!START", "HAND_REF:1 HAND_REASON:timeout", False),
    ("!RESUME", "HAND_REF:1 HAND_REASON:none", True),
])
def test_hand_reference_after_start_or_resume(robot, monkeypatch, command, feedback, allowed):
    original = robot.link.request

    def request(value, **options):
        result = original(value, **options)
        if value == "!START":
            result["lines"] = ["Started OK STATE:NORMAL"]
        elif value == "#STATUS":
            # 即使开度回读为闭合端，也必须以主控同批返回的参考和有效性为准。
            result["lines"].insert(-1, feedback if command in robot.link.commands else "HAND_REF:0")
        return result

    monkeypatch.setattr(robot.link, "request", request)
    robot.link.hand_raw = 0
    assert not robot.refresh()["hand_reference"]
    if command == "!RESUME":
        robot.command("!STOP")
    robot.command(command)
    assert robot.snapshot()["hand_reference"] is allowed
    if allowed:
        robot.command("!HD_POS 50")
    else:
        with pytest.raises(ValueError):
            robot.command("!HD_POS 50")
    expected = ["!STOP", "!RESUME"] if command == "!RESUME" else ["!START"]
    if allowed:
        expected.append("!HD_POS 50")
    assert [value for value in robot.link.commands if value.startswith("!")] == expected


def test_ambiguous_old_feedback_rejected(robot):
    robot.link.pair = "1"
    robot.link.hand_field = "H:0:30.00"
    with pytest.raises(ValueError, match="互补"):
        robot.refresh()


@pytest.mark.parametrize("field", ["H:1:101.00", "H:0:nan", "H:2:50", "H:1", "H:0", "H:-1", "H:0:NA", "H:1:NA"])
def test_invalid_joint_hand_feedback(robot, field):
    robot.link.hand_field = field
    with pytest.raises(ValueError):
        robot.refresh()


def test_connection_only_queries_and_offline_hand_has_no_percent(robot):
    assert robot.link.commands == ["#GETJPOS", "#STATUS"]
    assert robot.snapshot()["hand_percent"] == 50
    robot.link.hand_online = False
    assert robot.refresh()["hand_percent"] is None


def test_transport_failure_releases_stale_port_and_allows_reconnect(robot):
    failed_link = robot.link
    failed_link.error = "串口连接中断：设备返回空数据"

    assert robot._handle_poll_error(failed_link, ConnectionError(failed_link.error))
    state = robot.snapshot()
    assert robot.link is None
    assert failed_link.closed
    assert not state["connected"]
    assert not state["port_open"]
    assert state["last_error"] == failed_link.error

    robot.connect("memory")
    assert robot.snapshot()["connected"]


@pytest.mark.parametrize("baudrate", [9600, 230400, 250000, 921600])
def test_custom_baudrate_reaches_transport_without_motion(tmp_path, baudrate):
    received = []

    def factory(port, rate, folder):
        received.append(rate)
        return FakeLink(port, rate, folder)

    value = SerialRobot(tmp_path, link_factory=factory)
    value.stop_event.set()
    value.worker.join(1)
    try:
        result = value.connect("memory", baudrate)
        assert received == [baudrate]
        assert result["status"]["baudrate"] == baudrate
        assert isinstance(value.link, FakeLink)
        assert value.link.commands == ["#GETJPOS", "#STATUS"]
    finally:
        value.close()


@pytest.mark.parametrize("baudrate", [0, -9600, 9600.5, "9600", True, None])
def test_invalid_baudrate_rejected_before_opening_port(tmp_path, baudrate):
    received = []
    def unexpected_factory(*args):
        received.append(args)
        raise AssertionError("无效波特率不应创建串口链路")

    value = SerialRobot(tmp_path, link_factory=unexpected_factory)
    value.stop_event.set()
    value.worker.join(1)
    try:
        with pytest.raises(ValueError, match="波特率"):
            value.connect("memory", baudrate)
        assert received == []
    finally:
        value.close()


def test_manual_query_and_automatic_refresh_have_distinct_sources(robot):
    assert robot.link.sources == ["poll", "poll"]
    robot.command("#STATUS")
    assert robot.link.sources == ["poll", "poll", "operation", "poll", "poll"]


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
        terminal: str | None = "canceled"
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
        "finished": True, "stalled": True, "expected_stall": False,
    }
    assert result["fault_detail"]["node"] == "7"
    assert result["fault_detail"]["age_ms"] == "10343"


def test_diagnostics_marks_expected_hand_stall_without_masking_faults():
    result = parse_diagnostics([
        "HD[7] OL age=12ms angle=-194.22 finished=1 stalled=0 expected_stall=1",
    ])
    assert result["nodes"][0]["stalled"] is False
    assert result["nodes"][0]["expected_stall"] is True


def test_waiting_operation_visible_during_blocking_command(robot):
    original = robot.link.request
    started, release = threading.Event(), threading.Event()
    errors = []

    def request(command, timeout=8, *, source="operation"):
        if command == "!HOME":
            started.set()
            assert release.wait(2)
        return original(command, timeout, source=source)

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
    def request(command, timeout=8, *, source="operation"):
        if command == "!HOME":
            raise ValueError("Home Error: node_safety_latched node=7")
        return original(command, timeout, source=source)
    robot.link.request = request
    with pytest.raises(ValueError):
        robot.command("!HOME")
    state = robot.snapshot()
    assert state["requires_review"]
    assert state["operation"]["state"] == "failed"
    assert "node=7" in state["operation"]["error"]
    assert not robot.pending_operations


def test_replay_allows_six_axis_motion_with_offline_hand(robot, monkeypatch):
    robot.link.hand_online = False
    point = SimpleNamespace(joints_deg=[0, 0, 90, 0, 0, 0], speed=5, hand_action="none")
    commands = []
    monkeypatch.setattr(robot, "_motion", lambda command, control: commands.append(command))
    robot.execute(point, 1, None)
    assert commands == ["&0.00,0.00,90.00,0.00,0.00,0.00,5.00"]


@pytest.mark.parametrize("command,waits_for_poll", [("!RESUME", True), ("!PAUSE", False), ("!STOP", False)])
def test_resume_waits_for_poll_but_urgent_controls_send_immediately(robot, command, waits_for_poll):
    original = robot.link.request
    entered, sent = threading.Event(), threading.Event()
    errors = []

    def request(value, timeout=8, *, source="operation"):
        if value == command:
            sent.set()
        return original(value, timeout, source=source)

    def control():
        entered.set()
        try:
            robot.command(command)
        except Exception as error:
            errors.append(error)

    robot.link.request = request
    with robot.refresh_lock:
        thread = threading.Thread(target=control)
        thread.start()
        assert entered.wait(1)
        sent_during_poll = sent.wait(0.2)
    thread.join(2)
    assert sent_during_poll is not waits_for_poll
    assert sent.is_set()
    assert not thread.is_alive()
    assert not errors


def test_home_wait_allows_pause_resume_and_stop_but_blocks_new_motion(robot, monkeypatch):
    # 同一时钟刻度内的并发控制也必须拥有独立记录。
    monkeypatch.setattr("robot_link.device.time.time_ns", lambda: 7)
    original = robot.link.request
    started, release = threading.Event(), threading.Event()
    errors = []

    def request(command, timeout=8, *, source="operation"):
        if command == "!HOME":
            started.set()
            assert release.wait(3)
        return original(command, timeout, source=source)

    robot.link.request = request

    def home():
        try:
            robot.command("!HOME")
        except Exception as error:
            errors.append(error)

    thread = threading.Thread(target=home)
    thread.start()
    try:
        assert started.wait(1)
        with pytest.raises(ValueError, match="已有设备操作"):
            robot.command("!HD_C")
        for command in ("!PAUSE", "!RESUME", "!STOP"):
            robot.command(command)
            assert command in robot.link.commands
        assert "!HD_C" not in robot.link.commands
        assert robot.review_required
    finally:
        release.set()
        thread.join(3)
    assert not errors
    assert not thread.is_alive()


@pytest.mark.parametrize("current,target,expected", [
    (50, 50, []), (50.2, 50.1, []), (50.6, 50, ["!HD_POS 50"]),
    (50, 0, ["!HD_POS 0"]), (0, 0, []),
])
def test_replay_uses_latest_quantized_feedback(robot, monkeypatch, current, target, expected):
    robot.reference = True
    # 开始时与目标一致，六轴完成后模拟手爪受扰动，以防仅按旧反馈去重。
    robot.link.hand_raw = -2 * target
    commands = []

    def motion(command, control):
        commands.append(command)
        robot.link.hand_raw = -2 * (current if command.startswith('&') else round(target))

    monkeypatch.setattr(robot, '_motion', motion)
    point = SimpleNamespace(joints_deg=[0, 0, 90, 0, 0, 0], speed=5,
                            hand_action='percent', hand_percent=target)
    robot.execute(point, 1, None)
    assert [command for command in commands if command.startswith('!HD')] == expected


def test_replay_does_not_treat_invalid_hand_feedback_as_unchanged(robot, monkeypatch):
    robot.reference = True
    original = robot.refresh
    commands = []

    def refresh():
        state = original()
        return {**state, 'hand_percent': None}

    monkeypatch.setattr(robot, 'refresh', refresh)
    monkeypatch.setattr(robot, '_motion', lambda command, control: commands.append(command))
    point = SimpleNamespace(joints_deg=[0, 0, 90, 0, 0, 0], speed=5,
                            hand_action='percent', hand_percent=50)
    with pytest.raises(ValueError, match='反馈无效'):
        robot.execute(point, 1, None)
    assert not any(command.startswith('!HD') for command in commands)


def test_open_at_limit_still_establishes_reference_without_faking_it(robot, monkeypatch):
    robot.link.hand_raw = -200
    commands = []
    monkeypatch.setattr(robot, '_motion', lambda command, control: commands.append(command))
    point = SimpleNamespace(joints_deg=[0, 0, 90, 0, 0, 0], speed=5,
                            hand_action='open', hand_percent=100)
    robot.execute(point, 1, None)
    robot.execute(point, 1, None)
    assert commands.count('!HD_O') == 1
    assert robot.reference
