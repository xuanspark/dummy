"""ROS网关命令目录与日志推送测试，运行器为隔离替身。"""


def test_catalog_without_device_access(client, monkeypatch):
    def unavailable(*args):
        raise AssertionError("命令目录不能访问设备")
    monkeypatch.setattr(client.app.state.runtime, "device_operation", unavailable)
    response = client.get("/api/device/commands")
    assert response.status_code == 200
    assert any(row["name"] == "#STATUS" and row["readonly"] for row in response.json()["commands"])


def test_websocket_carries_raw_logs(client, monkeypatch):
    runtime = client.app.state.runtime
    monkeypatch.setattr(runtime, "status", lambda: {"simulation": False, "connected": True, "log_session_id": "fixture"})
    calls = []

    def logs(name, payload):
        calls.append((name, payload))
        return {"session_id": "fixture", "cursor": 1, "entries": [
            {"seq": 1, "direction": "rx", "text": "R:42 Status OK", "transaction_id": 42},
        ]}
    monkeypatch.setattr(runtime, "device_operation", logs)
    with client.websocket_connect("/ws/status") as socket:
        assert socket.receive_json()["type"] == "status"
        packet = socket.receive_json()
        assert packet["logs"]["entries"][0]["text"] == "R:42 Status OK"
        assert packet["logs"]["entries"][0]["transaction_id"] == 42
    assert calls[0] == ("logs", {"after": 0})
