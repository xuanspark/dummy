"""有 ROS 2 环境时验证三节点内嵌启动和实际 Action 网关。"""

import threading
import time

import pytest

pytest.importorskip("rclpy", reason="本机未安装 ROS 2，不能执行节点集成测试")

from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


def wait_for(predicate, timeout=8):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        value = predicate()
        if value:
            return value
        time.sleep(0.02)
    raise AssertionError("未在时限内收到预期的 ROS 2 状态")


@pytest.fixture
def ros_client(tmp_path):
    with TestClient(create_app(Settings(tmp_path / "gateway.db", "ros2_embedded"))) as client:
        wait_for(lambda: client.get('/api/status').json().get("connected"))
        yield client


def wait_task(client, task_id, state):
    return wait_for(lambda: (
        task if (task := client.get(f'/api/tasks/{task_id}').json())["state"] == state else None
    ))


def test_ros_program_record_and_replay(ros_client):
    client = ros_client
    program = client.post('/api/programs', json={"name": "虚拟机示教验收", "points": []}).json()
    assert client.post('/api/teach/mode', json={"enabled": True}).status_code == 200
    recorded = client.post(f'/api/programs/{program["id"]}/record')
    assert recorded.status_code == 200
    point = recorded.json()["points"][0]
    assert point["joints_deg"] == [0, 0, 90, 0, 0, 0]
    assert client.post('/api/teach/mode', json={"enabled": False}).status_code == 200
    result = client.post(f'/api/programs/{program["id"]}/run', json={"loops": 2})
    assert result.status_code == 202
    task = wait_task(client, result.json()["task_id"], "succeeded")
    assert task["progress"]["completed_points"] == 2
    assert task["runtime"] == "ros2_embedded"
    with client.websocket_connect('/ws/status') as socket:
        packet = socket.receive_json()
        assert packet["robot"]["runtime"] == "ros2_embedded"
        assert packet["robot"]["simulation"] is True


@pytest.mark.parametrize("command, state", [("stop", "stopped"), ("cancel", "canceled")])
def test_ros_task_control_and_exclusion(ros_client, command, state):
    client = ros_client
    motion = {"joints_deg": [12, 0, 90, 0, 0, 0], "dwell_ms": 3000}
    result = client.post('/api/motion', json=motion)
    assert result.status_code == 202
    task_id = result.json()["task_id"]
    wait_task(client, task_id, "dwelling")
    assert client.post('/api/motion', json=motion).status_code == 422
    assert client.post('/api/teach/mode', json={"enabled": True}).status_code == 422
    control_url = f'/api/tasks/{task_id}/control'
    assert client.post(control_url, json={"command": "pause"}).json()["accepted"]
    wait_task(client, task_id, "paused")
    assert client.post(control_url, json={"command": "resume"}).json()["accepted"]
    wait_task(client, task_id, "dwelling")
    assert client.post(control_url, json={"command": command}).json()["accepted"]
    wait_task(client, task_id, state)
    wait_for(lambda: client.get('/api/status').json()["active_task_id"] is None)


@pytest.mark.parametrize("phase", ["before_dispatch", "in_step"])
def test_pause_holds_program_without_latching_driver(ros_client, monkeypatch, phase):
    """派发前不许起动，已派发的点位连同手爪完成后暂停，恢复不重放。"""
    client = ros_client
    driver, manager = client.app.state.runtime.embedded_nodes
    assert driver.mode == "simulation"
    robot = driver.robot
    reached, release = threading.Event(), threading.Event()
    held = []

    def hold_once(original):
        def wrapped(*args, **kwargs):
            if not reached.is_set():
                reached.set()
                assert release.wait(6)
                if phase == "in_step":
                    held.append(args[2].paused)
            return original(*args, **kwargs)
        return wrapped

    if phase == "before_dispatch":
        step = manager.step_client
        monkeypatch.setattr(step, "wait_for_server", hold_once(step.wait_for_server))
    else:
        monkeypatch.setattr(robot, "execute", hold_once(robot.execute))
    points = [
        {"joints_deg": [2, 0, 90, 0, 0, 0], "hand_action": "percent", "hand_percent": 25, "speed": 2},
        {"joints_deg": [0, 0, 90, 0, 0, 0], "hand_action": "close", "speed": 2},
    ]
    program = client.post("/api/programs", json={"name": "暂停边界", "points": points}).json()
    task_id = client.post(f'/api/programs/{program["id"]}/run', json={}).json()["task_id"]
    url = f"/api/tasks/{task_id}/control"
    try:
        assert reached.wait(5)
        wait_task(client, task_id, "running")
        assert client.post(url, json={"command": "pause"}).json()["accepted"]
    finally:
        release.set()
    wait_task(client, task_id, "paused")
    if phase == "before_dispatch":
        assert robot.commands == []
    else:
        assert held == [False]
        assert len(robot.commands) == 2 and robot.hand_percent == 25
    assert client.post(url, json={"command": "resume"}).json()["accepted"]
    task = wait_task(client, task_id, "succeeded")
    assert task["progress"]["completed_points"] == 2
    assert len(robot.commands) == 4 and robot.hand_percent == 0
    wait_for(lambda: client.get("/api/status").json()["active_task_id"] is None)


def test_embedded_ros_gateway(tmp_path):
    application = create_app(Settings(tmp_path / "ros.db", "ros2_embedded"))
    with TestClient(application) as client:
        deadline = time.monotonic() + 8
        while time.monotonic() < deadline:
            if client.get('/api/status').json()["connected"]:
                break
            time.sleep(0.05)
        assert client.get('/api/status').json()["connected"]
        assert client.get('/api/health').json()["runtime"] == "ros2_embedded"
        runtime = application.state.runtime
        assert {"robot_driver", "task_manager", "web_gateway"}.issubset(set(runtime.get_node_names()))
        assert client.post('/api/teach/mode', json={"enabled": True}).json()["teaching"] is True
        assert client.post('/api/teach/mode', json={"enabled": False}).json()["teaching"] is False
        response = client.post('/api/motion', json={"joints_deg": [10, 0, 90, 0, 0, 0]})
        assert response.status_code == 202
        task_id = response.json()["task_id"]
        deadline = time.monotonic() + 8
        while time.monotonic() < deadline:
            task = client.get(f'/api/tasks/{task_id}').json()
            if task["state"] == "succeeded":
                break
            time.sleep(0.05)
        assert task["state"] == "succeeded"
        assert task["runtime"] == "ros2_embedded"
