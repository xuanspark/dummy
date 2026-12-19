"""核验设备快照与ROS消息分别计龄，防止断流期间持续发布的旧值被认为是新数据。"""

import threading
from unittest.mock import Mock

import pytest

pytest.importorskip("rclpy", reason="需要ROS 2运行库加载真实网关实现")

from app.core import ros_gateway


def isolated_runtime(latest, last_status):
    """仅构造状态计算需要的字段，不启动 ROS 节点或连接设备。"""
    runtime = object.__new__(ros_gateway.RosRuntime)
    runtime.lock = threading.RLock()
    runtime.latest = dict(latest)
    runtime.last_status = last_status
    runtime.mode = "ros2"
    runtime.active_id = None
    runtime.faulted = False
    return runtime


@pytest.mark.parametrize(
    "latest, ros_age, expected_age, expected_connected",
    [
        ({"connected": True, "status_age_ms": 100}, 0.5, 600, True),
        ({"connected": False, "status_age_ms": 14000}, 0.25, 14250, False),
        ({"connected": True, "status_age_ms": 2900}, 0.25, 3150, False),
        ({"connected": True, "status_age_ms": 100}, 2.5, 2600, False),
        ({"connected": True, "status_age_ms": None}, 0.25, None, False),
        ({"connected": True, "simulation": True}, 0.5, 500, True),
        ({"connected": False, "simulation": True}, 0.5, 500, False),
    ],
)
def test_status_keeps_device_and_ros_freshness_separate(
    monkeypatch, latest, ros_age, expected_age, expected_connected,
):
    runtime = isolated_runtime(latest, 128 - ros_age)
    monkeypatch.setattr(ros_gateway.time, "monotonic", lambda: 128)

    result = ros_gateway.RosRuntime.status(runtime)

    assert result["status_age_ms"] == expected_age
    assert result["ros_status_age_ms"] == int(ros_age * 1000)
    assert result["connected"] is expected_connected
    assert runtime.latest == latest


def test_status_before_first_ros_message_is_unknown(monkeypatch):
    runtime = isolated_runtime({}, 0)
    monkeypatch.setattr(ros_gateway.time, "monotonic", lambda: 128)

    result = ros_gateway.RosRuntime.status(runtime)

    assert result["status_age_ms"] is None
    assert result["ros_status_age_ms"] is None
    assert result["connected"] is False


@pytest.mark.parametrize("change", [
    {"enabled": False}, {"requires_review": True}, {"state": "EMERGENCY_STOP"},
    {"queue": 1}, {"status_age_ms": 3100},
])
def test_rejected_submission_creates_no_task_or_action_goal(point_data, change):
    status = {
        "connected": True, "enabled": True, "simulation": False, "status_age_ms": 10,
        "state": "NORMAL", "fault": "none", "requires_review": False,
        "active": False, "queue": 0, "teaching": False,
        "nodes": [{"id": n, "online": True, "age_ms": 10} for n in range(1, 8)],
        **change,
    }
    runtime = isolated_runtime(status, ros_gateway.time.monotonic())
    runtime.client = Mock()
    runtime.client.wait_for_server.return_value = True
    runtime.store = Mock()
    with pytest.raises(ValueError):
        runtime.submit({"program": {"points": [point_data]}, "options": {}})
    runtime.store.create_task.assert_not_called()
    runtime.client.send_goal_async.assert_not_called()
    assert runtime.active_id is None
