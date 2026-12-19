"""桌面关闭保护、同源限制和独立数据库，使用临时目录与未连接设备。"""

import sys
from types import SimpleNamespace

from fastapi.testclient import TestClient
import pytest
from starlette.websockets import WebSocketDisconnect

from desktop_service import can_shutdown, create_service


ORIGIN = "http://127.0.0.1:18080"
TOKEN = {"x-desktop-token": "test-token"}


@pytest.mark.parametrize("condition", [
    {"active": True}, {"enabled": True}, {"teaching": True}, {"queue": 1}, {"hand_enabled": True},
    {"queue": None}, {"active_task_id": 1}, {"operation": {"state": "waiting"}},
    {"requires_review": True}, {"connected": False, "port_open": True},
])
def test_exit_blocked_until_confirmed_idle(condition):
    idle = {"connected": True, "enabled": False, "teaching": False, "active": False, "queue": 0}
    assert can_shutdown(idle)
    assert not can_shutdown({**idle, **condition})


def test_serial_desktop_shutdown_and_origin(tmp_path, monkeypatch):
    assets = tmp_path / "frontend"
    assets.mkdir()
    (assets / "index.html").write_text("test", encoding="utf-8")
    monkeypatch.setattr(sys, "frozen", True, raising=False)
    monkeypatch.setattr(sys, "_MEIPASS", str(tmp_path), raising=False)
    guard = create_service(tmp_path, ORIGIN, "test-token", headless=True)
    app = guard.app
    app.state.server = SimpleNamespace(should_exit=False)
    with TestClient(guard, base_url=ORIGIN) as client:
        assert client.get("/").text == "test"
        assert app.state.store.path == tmp_path / "teach.db"
        assert not client.get("/api/status").json()["port_open"]
        other = {"origin": "http://127.0.0.1:18081"}
        assert client.post("/api/programs", headers=other, json={"name": "拒绝"}).status_code == 403
        assert client.post("/api/programs", json={"name": "未提供来源"}).status_code == 403
        with pytest.raises(WebSocketDisconnect):
            with client.websocket_connect("/ws/status", headers=other):
                pass
        assert client.get("/api/programs").json() == []
        assert client.post("/api/programs", headers={"origin": ORIGIN}, json={"name": "测试"}).status_code == 201
        assert client.post("/__desktop/shutdown", headers=other | TOKEN).status_code == 403
        assert client.post("/__desktop/shutdown").status_code == 403
        app.state.runtime.device.current["active"] = True
        assert client.post("/__desktop/shutdown", headers=TOKEN).status_code == 409
        assert not app.state.server.should_exit
        app.state.runtime.device.current["active"] = False
        assert client.post("/__desktop/shutdown", headers=TOKEN).status_code == 200
        assert app.state.server.should_exit
        assert client.post("/api/programs", headers={"origin": ORIGIN}, json={"name": "退出中"}).status_code == 503
