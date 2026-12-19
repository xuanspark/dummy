"""验证桌面代理的同源策略、原始响应与 ROS 状态保护，不访问现场网络。"""

from types import SimpleNamespace
import sys

from fastapi.testclient import TestClient
import httpx
import pytest
from starlette.websockets import WebSocketDisconnect

from desktop_service import create_service


ORIGIN = "http://127.0.0.1:18080"
TARGET = "http://127.0.0.1:18081"
TOKEN = {"x-desktop-token": "test-token"}


def test_isolated_desktop_proxy(tmp_path, monkeypatch):
    assets = tmp_path / "frontend"
    assets.mkdir()
    (assets / "index.html").write_text("test", encoding="utf-8")
    monkeypatch.setattr(sys, "frozen", True, raising=False)
    monkeypatch.setattr(sys, "_MEIPASS", str(tmp_path), raising=False)
    monkeypatch.setenv("T3_BACKEND_URL", TARGET)
    guard = create_service(tmp_path, ORIGIN, "test-token", headless=True)
    app = guard.app
    app.state.server = SimpleNamespace(should_exit=False)
    seen = []
    status = {"connected": True, "enabled": True, "teaching": False, "active": False, "queue": 0}

    def upstream(request):
        seen.append(request)
        if request.url.path == "/api/status":
            if not status:
                raise httpx.ConnectError("断开")
            return httpx.Response(200, json=status)
        return httpx.Response(422, json={"detail": "参数不合法"})

    client_type = httpx.AsyncClient
    monkeypatch.setattr(httpx, "AsyncClient", lambda **options: client_type(
        **options, transport=httpx.MockTransport(upstream)
    ))
    with TestClient(guard, base_url=ORIGIN) as client:
        assert client.get("/").text == "test"
        assert client.post("/api/programs", headers={"origin": TARGET}).status_code == 403
        with pytest.raises(WebSocketDisconnect):
            with client.websocket_connect("/ws/status", headers={"origin": TARGET}):
                pass
        assert not seen
        response = client.post("/api/programs?q=1&q=2", headers={"origin": ORIGIN}, json={"name": "测试"})
        assert str(seen[0].url) == TARGET + "/api/programs?q=1&q=2"
        assert seen[0].headers["origin"] == TARGET
        assert response.status_code == 422 and response.json()["detail"] == "参数不合法"
        assert client.post("/__desktop/shutdown", headers=TOKEN).status_code == 409
        status.clear()
        assert client.post("/__desktop/shutdown", headers=TOKEN).status_code == 409
        assert not app.state.server.should_exit
        status.update(connected=False, port_open=False)
        assert client.post("/__desktop/shutdown", headers=TOKEN).status_code == 200
        assert app.state.server.should_exit
        assert not (tmp_path / "teach.db").exists()
