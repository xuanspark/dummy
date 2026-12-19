"""验证点位限制、顺序、暂停、取消和失败后的行为。"""

from concurrent.futures import ThreadPoolExecutor
import threading

import pytest

from robot_core.engine import RunControl, run_program
from robot_core.models import HOME_JOINTS, Point, motion_command, validate_program
from robot_core.simulator import SimulatedRobot


@pytest.mark.parametrize("joints", [
    (171, 0, 90, 0, 0, 0),
    (0, -76, 90, 0, 0, 0),
    (0, 0, 34, 0, 0, 0),
    (0, 0, 90, 181, 0, 0),
    (0, 0, 90, 0, -101, 0),
    (0, 0, 90, 0, 0, 181),
    (0, 0, float("nan"), 0, 0, 0),
    (0, 0, 90),
])
def test_reject_invalid_joints(joints):
    with pytest.raises(ValueError):
        Point(joints)


@pytest.mark.parametrize("fields", [
    {"speed": 0}, {"speed": float("inf")}, {"hand_percent": 101},
    {"dwell_ms": -1}, {"dwell_ms": 1.5}, {"hand_action": "invalid"},
])
def test_reject_invalid_point_fields(fields):
    with pytest.raises(ValueError):
        Point(HOME_JOINTS, **fields)


def test_program_validation_and_speed_clamp():
    point = Point(HOME_JOINTS, speed=60)
    assert motion_command(point, 3).endswith(",100.0000")
    for options in ({"loops": 0}, {"speed_scale": 0}, {"start_index": 1}):
        with pytest.raises(ValueError):
            validate_program([point], **options)
    with pytest.raises(ValueError):
        validate_program([])


def test_sequence_hand_actions_and_loops():
    robot = SimulatedRobot(step_seconds=0.001)
    points = [Point(HOME_JOINTS), Point((10, 0, 90, 0, 0, 0), hand_action="open")]
    events = []
    state, completed, _ = run_program(robot, points, RunControl(), events.append, loops=2, start_index=1)
    assert (state, completed) == ("succeeded", 2)
    assert robot.commands == [motion_command(points[1]), "!HD_O", motion_command(points[1])]
    assert robot.snapshot()["joints_deg"][0] == 10


def test_program_speed_overrides_each_point_without_mutating_point_speed():
    robot = SimulatedRobot(step_seconds=0.001)
    points = [
        Point(HOME_JOINTS, speed=2),
        Point((10, 0, 90, 0, 0, 0), speed=9),
    ]
    state, completed, _ = run_program(
        robot, points, RunControl(), lambda event: None, program_speed=12, speed_scale=0.5,
    )
    assert (state, completed) == ("succeeded", 2)
    assert [command.rsplit(',', 1)[-1] for command in robot.commands] == ["6.0000", "6.0000"]
    assert [point.speed for point in points] == [2, 9]


def test_teach_uses_required_commands_and_blocks_motion():
    robot = SimulatedRobot(step_seconds=0.001)
    robot.set_teach(True)
    assert robot.snapshot()["enabled"] is False
    with pytest.raises(ValueError):
        robot.execute(Point(HOME_JOINTS), 1, RunControl())
    robot.set_teach(False)
    assert robot.commands == ["!TEACH_ON", "!TEACH_OFF"]
    assert robot.snapshot()["enabled"] is True


def test_failure_does_not_execute_next_point():
    class BrokenDevice:
        calls = 0

        def execute(self, point, scale, control):
            self.calls += 1
            raise TimeoutError("模拟通信超时")

    robot = BrokenDevice()
    events = []
    state, completed, message = run_program(robot, [Point(HOME_JOINTS)] * 3, RunControl(), events.append)
    assert state == "failed" and completed == 0
    assert robot.calls == 1 and "超时" in message


@pytest.mark.parametrize("command,expected", [("stop", "stopped"), ("cancel", "canceled")])
def test_interrupt_active_motion(command, expected):
    entered = threading.Event()
    control = RunControl()
    robot = SimulatedRobot(step_seconds=0.5)
    points = [Point((30, 0, 90, 0, 0, 0)), Point(HOME_JOINTS)]
    with ThreadPoolExecutor() as pool:
        future = pool.submit(run_program, robot, points, control, lambda event: entered.set())
        assert entered.wait(2)
        control.command(command)
        state, completed, _ = future.result(timeout=2)
    assert state == expected and completed == 0
    assert len(robot.commands) <= 1
    assert robot.snapshot()["active"] is False
    with pytest.raises(ValueError):
        control.command("resume")


def test_pause_waits_at_boundary_and_resume_completes():
    control = RunControl()
    control.command("pause")
    paused = threading.Event()
    robot = SimulatedRobot(step_seconds=0.001)
    with ThreadPoolExecutor() as pool:
        future = pool.submit(run_program, robot, [Point(HOME_JOINTS)], control, lambda event: paused.set())
        assert paused.wait(2)
        assert robot.commands == []
        assert not future.done()
        control.command("resume")
        assert future.result(timeout=2)[0] == "succeeded"


def test_pause_during_dwell_does_not_finish_early():
    control = RunControl()
    paused = threading.Event()
    resumed = threading.Event()

    def emit(event):
        if event["state"] == "dwelling" and not resumed.is_set():
            control.command("pause")
        if event["state"] == "paused":
            paused.set()

    with ThreadPoolExecutor() as pool:
        future = pool.submit(run_program, SimulatedRobot(0.001), [Point(HOME_JOINTS, dwell_ms=100)], control, emit)
        assert paused.wait(2)
        assert not threading.Event().wait(0.15)
        assert not future.done()
        resumed.set()
        control.command("resume")
        assert future.result(timeout=2)[0] == "succeeded"
