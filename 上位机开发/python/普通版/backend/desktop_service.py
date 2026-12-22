"""桌面同源接口与设备退出保护；只允许回环地址。"""

import secrets
import sys
from pathlib import Path

from fastapi import Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.datastructures import Headers

from desktop_backend import create_backend, status_for_exit


def can_shutdown(status):
    if (not isinstance(status, dict) or status.get("active") or status.get("active_task_id")
            or status.get("teaching") or status.get("requires_review")
            or status.get("queue") or (status.get("operation") or {}).get("state") == "waiting"):
        return False
    if status.get("simulation") is True:
        return True
    if status.get("enabled") or status.get("hand_enabled"):
        return False
    if status.get("connected") is False and status.get("port_open") is False:
        return True
    return (status.get("connected") is True and status.get("enabled") is False
            and status.get("active") is False and status.get("teaching") is False
            and status.get("queue") == 0)


class DesktopGuard:
    """同一个事件循环内检查退出与写入；不让长动作阻塞急停请求。"""

    def __init__(self, app, origin):
        self.app = app
        self.origin = origin
        self.host = origin.removeprefix("http://")
        self.pending = 0
        self.revision = 0
        self.draining = False

    async def reserve_exit(self):
        if self.pending or self.draining:
            return False
        revision = self.revision
        status = await status_for_exit(self.app)
        if self.draining or self.revision != revision or not can_shutdown(status):
            return False
        self.draining = True
        return True

    async def __call__(self, scope, receive, send):
        if scope["type"] not in {"http", "websocket"}:
            return await self.app(scope, receive, send)

        headers = Headers(scope=scope)
        origins = headers.getlist("origin")
        socket = scope["type"] == "websocket"
        shutdown = scope["path"] == "/__desktop/shutdown"
        writing = not socket and scope["method"] not in {"GET", "HEAD", "OPTIONS"}
        allowed = (headers.getlist("host") == [self.host]
                   and (not origins or origins == [self.origin])
                   and headers.get("sec-fetch-site") in (None, "none", "same-origin"))
        if not allowed or (writing and not shutdown and not origins):
            if socket:
                return await send({"type": "websocket.close", "code": 1008})
            response = JSONResponse({"detail": "仅接受本机工作台的请求"}, status_code=403)
            return await response(scope, receive, send)
        if not writing or shutdown:
            return await self.app(scope, receive, send)
        if self.draining:
            response = JSONResponse({"detail": "工作台正在关闭"}, status_code=503)
            return await response(scope, receive, send)
        self.pending += 1
        self.revision += 1
        try:
            return await self.app(scope, receive, send)
        finally:
            self.pending -= 1


def create_service(data_dir, origin, token, *, headless, export_directory=None):
    assets = (Path(sys._MEIPASS) / "frontend" if getattr(sys, "frozen", False)
              else Path(__file__).resolve().parents[1] / "frontend" / "dist")
    if not (assets / "index.html").is_file():
        raise FileNotFoundError("未找到工作台页面，请先构建本版前端。")

    app = create_backend(data_dir, origin, export_directory=export_directory)
    guard = DesktopGuard(app, origin)
    if headless:
        @app.post("/__desktop/shutdown", include_in_schema=False)
        async def shutdown(request: Request):
            if not secrets.compare_digest(request.headers.get("x-desktop-token", "").encode(), token.encode()):
                return JSONResponse({"detail": "无效的退出凭据"}, status_code=403)
            if not await guard.reserve_exit():
                return JSONResponse({"detail": "设备忙或状态待复核，暂时不能关闭"}, status_code=409)
            app.state.server.should_exit = True
            return {"accepted": True}

    app.mount("/", StaticFiles(directory=assets, html=True), name="desktop_frontend")
    return guard
