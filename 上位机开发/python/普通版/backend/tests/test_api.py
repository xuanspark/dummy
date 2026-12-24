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
    health = client.get("/api/health").json()
    assert health["runtime"] == "local_simulation"
    assert health["version"] == client.get("/openapi.json").json()["info"]["version"]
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


def test_jog_endpoint_returns_json_and_accepts_a_valid_point(client, point_data):
    response = client.post("/api/motion/jog", json=point_data)
    assert response.status_code == 202
    assert response.json()["accepted"] is True


def test_program_speed_is_separate_from_point_speed(client, point_data):
    first = {**point_data, "speed": 2}
    second = {**point_data, "joints_deg": [10, 0, 90, 0, 0, 0], "speed": 8}
    response = client.post(
        "/api/programs", json={"name": "程序速度", "program_speed": 12, "points": [first, second]},
    )
    assert response.status_code == 201
    program = response.json()
    assert program["program_speed"] == 12
    assert [point["speed"] for point in program["points"]] == [2, 8]
    task_id = client.post(f"/api/programs/{program['id']}/run", json={}).json()["task_id"]
    assert wait_task(client, task_id, {"succeeded"})["state"] == "succeeded"
    commands = client.app.state.runtime.device.commands
    assert [command.rsplit(",", 1)[-1] for command in commands] == ["12.00", "12.00"]
    point_speed_task = client.post(
        f"/api/programs/{program['id']}/run", json={"program_speed": 0},
    ).json()["task_id"]
    assert wait_task(client, point_speed_task, {"succeeded"})["state"] == "succeeded"
    assert [command.rsplit(",", 1)[-1] for command in commands[-2:]] == ["2.00", "8.00"]
    client.put("/api/settings", json={"edit_speed_limit": 2})
    single_id = client.post("/api/motion", json={**first, "speed": 20}).json()["task_id"]
    assert wait_task(client, single_id, {"succeeded"})["state"] == "succeeded"
    assert client.app.state.runtime.device.commands[-1].rsplit(",", 1)[-1] == "20.00"


def test_stale_feedback_blocks_both_task_entries_without_creating_history(client, point_data, monkeypatch):
    program = client.post("/api/programs", json={"name": "反馈中断", "points": [point_data]}).json()
    device = client.app.state.runtime.device
    status = {
        **device.snapshot(), "simulation": False, "state": "NORMAL", "fault": "none",
        "queue": 0, "requires_review": False,
        "nodes": [{"id": n, "online": True, "age_ms": 10} for n in range(1, 8)],
    }
    status["nodes"][-1]["age_ms"] = 251
    monkeypatch.setattr(device, "snapshot", lambda: status)
    assert client.post("/api/motion", json=point_data).status_code == 422
    assert client.post(f"/api/programs/{program['id']}/run", json={}).status_code == 422
    assert client.get("/api/tasks").json() == []
    assert client.get("/api/status").json()["active_task_id"] is None
    assert device.commands == []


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


@pytest.mark.parametrize("mode", ["EDIT", "DRAG"])
def test_delete_last_program_preserves_teach_mode(client, point_data, mode):
    program = client.post("/api/programs", json={"name": "示教程序", "points": [point_data]}).json()
    body = {"enabled": True, "mode": mode, "supported_by_operator": mode == "DRAG"}
    assert client.post("/api/teach/mode", json=body).status_code == 200
    assert client.delete(f"/api/programs/{program['id']}").status_code == 200
    assert client.get("/api/programs").json() == []
    status = client.get("/api/status").json()
    assert status["teach_mode"] == mode
    assert status["enabled"] == (mode == "EDIT")
    assert client.post("/api/teach/mode", json={"enabled": False}).status_code == 200


@pytest.mark.parametrize("pending", [{"active": True}, {"queue": 1}])
def test_delete_blocked_by_device_motion_or_queue(client, point_data, pending, monkeypatch):
    program = client.post("/api/programs", json={"name": "保护程序", "points": [point_data]}).json()
    path = f"/api/programs/{program['id']}"
    runtime = client.app.state.runtime
    status = {**runtime.status(), **pending}
    monkeypatch.setattr(runtime, "status", lambda: status)
    assert client.delete(path).status_code == 422
    assert client.get(path).json() == program


def test_delete_blocked_during_task(client, point_data):
    point = {**point_data, "dwell_ms": 2000}
    program = client.post("/api/programs", json={"name": "保护程序", "points": [point]}).json()
    path = f"/api/programs/{program['id']}"
    task_id = client.post(f"{path}/run", json={}).json()["task_id"]
    assert client.delete(path).status_code == 422
    assert client.get(path).json() == program
    assert client.post(f"/api/tasks/{task_id}/control", json={"command": "cancel"}).status_code == 200
    wait_task(client, task_id, {"canceled"})


def test_concurrent_submission_and_cancel(client, point_data):
    point = {**point_data, "dwell_ms": 2000}
    first = client.post("/api/motion", json=point).json()["task_id"]
    assert client.post("/api/motion", json=point).status_code == 422
    assert client.post("/api/teach/mode", json={"enabled": True}).status_code == 422
    result = client.post(f"/api/tasks/{first}/control", json={"command": "cancel"})
    assert result.status_code == 200
    assert wait_task(client, first, {"canceled"})["progress"]["completed_points"] == 0


def test_pause_resume_does_not_silently_apply_edit_limit(client, point_data):
    client.put("/api/settings", json={"edit_speed_limit": 2})
    task_id = client.post("/api/motion", json={**point_data, "speed": 20, "dwell_ms": 300}).json()["task_id"]
    client.post(f"/api/tasks/{task_id}/control", json={"command": "pause"})
    paused = wait_task(client, task_id, {"paused"})
    assert paused["snapshot"]["program"]["points"][0]["speed"] == 20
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
