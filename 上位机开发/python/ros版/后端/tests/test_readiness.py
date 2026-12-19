"""任务入口只接受没有未决操作且反馈有效的设备快照。"""

import pytest

from robot_link.readiness import require_task_ready


@pytest.fixture
def ready():
    return {
        "connected": True, "enabled": True, "simulation": False,
        "state": "NORMAL", "fault": "none", "requires_review": False,
        "teaching": False, "active": False, "queue": 0, "active_task_id": None,
        "nodes": [{"id": n, "online": True, "age_ms": 20} for n in range(1, 8)],
    }


@pytest.mark.parametrize("change", [
    {"connected": False}, {"enabled": False}, {"requires_review": True},
    {"teaching": True}, {"active": True}, {"active": None}, {"queue": 1}, {"queue": None},
    {"active_task_id": "running"}, {"fault": "node_safety_latched"},
    {"state": "EMERGENCY_STOP"}, {"state": "PAUSED"}, {"state": "PAUSE_PENDING"},
])
def test_cannot_submit_when_device_is_unavailable_or_busy(ready, change):
    with pytest.raises(ValueError):
        require_task_ready({**ready, **change})


@pytest.mark.parametrize("change", [
    {"id": 6}, {"online": False}, {"age_ms": None}, {"age_ms": "20"},
    {"age_ms": False}, {"age_ms": -1}, {"age_ms": 251},
])
def test_last_node_must_have_its_own_fresh_feedback(ready, change):
    ready["nodes"][-1].update(change)
    with pytest.raises(ValueError):
        require_task_ready(ready)


def test_missing_node_and_recovery_at_freshness_boundary(ready):
    hand = ready["nodes"].pop()
    with pytest.raises(ValueError):
        require_task_ready(ready)
    ready["nodes"].append({**hand, "age_ms": 250})
    require_task_ready(ready)


def test_simulated_run_without_node_details_still_requires_enable():
    state = {"simulation": True, "connected": True, "enabled": True}
    require_task_ready(state)
    with pytest.raises(ValueError):
        require_task_ready({**state, "enabled": False})
