"""验证普通版 HTTP API、任务调度和本地数据持久化。"""

import time

import pytest


def wait_task(client, task_id, states, timeout=4):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        task = client.get(f"/api/tasks/{task_id}").json()
        if task["state"] in states:
            return task
        time.sleep(0.01)
    raise AssertionError(f"task did not reach {states}")


def test_program_run_history_and_settings(client, point_data):
    assert client.get("/api/health").json()["runtime"] == "local_simulation"
    response = client.post("/api/programs", json={"name": "接口流程", "points": [point_data]})
    assert response.status_code == 201
    program_id = response.json()["id"]
    run = client.post(f"/api/programs/{program_id}/run", json={"loops": 2})
    assert run.status_code == 202
    task = wait_task(client, run.json()["task_id"], {"succeeded"})
    assert task["progress"]["completed_points"] == 2
    assert task["runtime"] == "local_simulation"
    assert client.get("/api/tasks").json()[0]["id"] == task["id"]
    assert len(client.get("/api/settings/limits").json()["joints"]) == 6


def test_teach_record_and_motion_exclusion(client):
    program = client.post("/api/programs", json={"name": "采集", "points": []}).json()
    assert client.post(f"/api/programs/{program['id']}/record").status_code == 422
    assert client.post("/api/teach/mode", json={"enabled": True}).status_code == 200
    recorded = client.post(f"/api/programs/{program['id']}/record").json()
    assert len(recorded["points"]) == 1
    assert client.post(f"/api/programs/{program['id']}/run", json={}).status_code == 422
    assert client.post("/api/teach/mode", json={"enabled": False}).status_code == 200


def test_limit_validation_and_missing_records(client, point_data):
    invalid = {**point_data, "joints_deg": [999, 0, 90, 0, 0, 0]}
    assert client.post("/api/programs", json={"name": "超限", "points": [invalid]}).status_code == 422
    assert client.get("/api/programs/9999").status_code == 404
    assert client.get("/api/programs").json() == []


def test_delete_program(client, point_data):
    program = client.post("/api/programs", json={"name": "删除程序", "points": [point_data]}).json()
    response = client.delete(f"/api/programs/{program['id']}")
    assert response.status_code == 200
    assert response.json()["deleted"] is True
    assert client.get(f"/api/programs/{program['id']}").status_code == 404


def test_delete_program_is_blocked_while_teaching_or_running(client, point_data):
    program = client.post("/api/programs", json={"name": "锁定程序", "points": [point_data]}).json()
    assert client.post("/api/teach/mode", json={"enabled": True}).status_code == 200
    assert client.delete(f"/api/programs/{program['id']}").status_code == 422
    assert client.post("/api/teach/mode", json={"enabled": False}).status_code == 200
    task = client.post(f"/api/programs/{program['id']}/run", json={}).json()
    assert client.delete(f"/api/programs/{program['id']}").status_code == 422
    client.post(f"/api/tasks/{task['task_id']}/control", json={"command": "cancel"})


def test_concurrent_submission_and_cancel(client, point_data):
    point = {**point_data, "dwell_ms": 2000}
    first = client.post("/api/motion", json=point).json()["task_id"]
    assert client.post("/api/motion", json=point).status_code == 422
    assert client.post("/api/teach/mode", json={"enabled": True}).status_code == 422
    result = client.post(f"/api/tasks/{first}/control", json={"command": "cancel"})
    assert result.status_code == 200
    assert wait_task(client, first, {"canceled"})["progress"]["completed_points"] == 0


def test_pause_resume_and_edit_limit(client, point_data):
    client.put("/api/settings", json={"edit_speed_limit": 2})
    task_id = client.post("/api/motion", json={**point_data, "speed": 20, "dwell_ms": 300}).json()["task_id"]
    client.post(f"/api/tasks/{task_id}/control", json={"command": "pause"})
    paused = wait_task(client, task_id, {"paused"})
    assert paused["snapshot"]["program"]["points"][0]["speed"] == 2
    client.post(f"/api/tasks/{task_id}/control", json={"command": "resume"})
    assert wait_task(client, task_id, {"succeeded"})["state"] == "succeeded"


def test_websocket_status(client):
    with client.websocket_connect("/ws/status") as socket:
        packet = socket.receive_json()
        assert packet["type"] == "status"
        assert packet["robot"]["simulation"] is True


def test_normal_runtime_rejects_unknown_mode(tmp_path):
    from fastapi.testclient import TestClient
    from app.config import Settings
    from app.main import create_app

    with pytest.raises(ValueError, match="普通版仅支持"):
        with TestClient(create_app(Settings(tmp_path / "test.db", "unknown"))):
            pass
