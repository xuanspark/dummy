"""ROS 2 桌面入口只转发本版接口，不加载本地串口驱动或模拟设备。"""

import asyncio
from contextlib import asynccontextmanager, suppress
import json
import os
from pathlib import Path
from urllib.parse import urlsplit

from fastapi import Body, FastAPI, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse, Response
import httpx
from websockets.asyncio.client import connect
from websockets.exceptions import WebSocketException


EDITION = "ros2"
APP_VERSION = "2.1.2"
DATA_NAMESPACE = "python-ros"
TITLE = "T3 机械臂控制台 · ROS 版"


def backend_url(origin):
    target = (os.environ.get("T3_BACKEND_URL") or "http://127.0.0.1:8016").rstrip("/")
    parts = urlsplit(target)
    if (parts.scheme not in {"http", "https"} or not parts.hostname or parts.port == 0
            or parts.username is not None or parts.password is not None
            or parts.path or parts.query or parts.fragment or target == origin):
        raise ValueError("请设置有效的 ROS 服务地址，不能使用桌面入口自身的端口。")
    return target


def observe(app, status):
    if isinstance(status, dict) and any(status.get(key) for key in (
        "connected", "port_open", "enabled", "active", "teaching", "active_task_id", "requires_review"
    )):
        app.state.device_seen = True


async def status_for_exit(app):
    # 上游服务启动失败且本窗口从未接触设备时可以关闭，不把掉线当成已失能。
    try:
        result = await app.state.client.get("/api/status", timeout=2)
        result.raise_for_status()
        status = result.json()
        observe(app, status)
        return status
    except (httpx.HTTPError, ValueError):
        if not app.state.device_seen:
            return {"connected": False, "port_open": False}
        return None


def download_directory():
    root = Path(os.environ.get("USERPROFILE") or Path.home())
    return Path(os.environ.get("T3_DOWNLOADS_DIR") or (root / "Downloads"))


def create_backend(data_dir, origin, export_directory=None):
    target = backend_url(origin)
    export_directory = export_directory or (data_dir / "logs")
    export_directory.mkdir(parents=True, exist_ok=True)

    @asynccontextmanager
    async def lifespan(app):
        async with httpx.AsyncClient(base_url=target, trust_env=False, timeout=110) as client:
            app.state.client = client
            app.state.device_seen = False
            yield

    app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)

    @app.post("/api/logs/export")
    async def export_logs(payload: dict = Body(...)):
        filename = Path(str(payload.get("filename", ""))).name
        content = payload.get("content")
        if not filename.endswith(".txt") or not filename or not isinstance(content, str):
            return JSONResponse({"detail": "日志文件名或内容无效"}, status_code=422)
        directory = export_directory
        directory.mkdir(parents=True, exist_ok=True)
        path = directory / filename
        if path.exists():
            stem = path.stem
            suffix = path.suffix
            index = 2
            while path.exists():
                path = directory / f"{stem}-{index}{suffix}"
                index += 1
        data = f"\ufeff{content}\n"
        path.write_text(data, encoding="utf-8")
        return {"path": str(path), "filename": path.name, "bytes": len(data.encode("utf-8"))}

    @app.api_route("/api/{path:path}", methods=["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"])
    async def proxy(path: str, request: Request):
        if any(segment in {".", ".."} for segment in path.split("/")):
            return JSONResponse({"detail": "无效的接口路径"}, status_code=400)
        headers = {"origin": target}
        if "content-type" in request.headers:
            headers["content-type"] = request.headers["content-type"]
        operating = request.method not in {"GET", "HEAD", "OPTIONS"} and (
            path.startswith(("device/", "tasks/", "teach/", "motion")) or path.endswith("/run")
        )
        try:
            result = await app.state.client.request(
                request.method, "/api/" + path, params=request.query_params.multi_items(),
                headers=headers, content=await request.body(),
            )
        except httpx.RequestError as exc:
            if operating and not isinstance(exc, (httpx.ConnectError, httpx.ConnectTimeout)):
                app.state.device_seen = True
            return JSONResponse({"detail": "ROS 服务不可达，请检查连接或转发端口"}, status_code=503)
        if operating:
            app.state.device_seen = True
        if path == "status" and result.is_success:
            with suppress(ValueError):
                observe(app, result.json())
        return Response(result.content, status_code=result.status_code, headers={
            name: result.headers[name] for name in ("content-type", "content-disposition", "cache-control")
            if name in result.headers
        })

    @app.websocket("/ws/status")
    async def status_socket(incoming: WebSocket):
        address = "ws" + target[4:] + "/ws/status"
        try:
            async with connect(address, origin=target, proxy=None, open_timeout=4, close_timeout=2) as stream:
                await incoming.accept()

                async def forward():
                    async for data in stream:
                        with suppress(ValueError, AttributeError):
                            observe(app, json.loads(data).get("robot"))
                        if isinstance(data, str):
                            await incoming.send_text(data)
                        else:
                            await incoming.send_bytes(data)

                # 本版 WebSocket 只订阅状态，设备写入一律使用受保护的 HTTP 接口。
                tasks = [asyncio.create_task(forward()), asyncio.create_task(incoming.receive())]
                try:
                    done, _ = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
                    for task in done:
                        task.result()
                finally:
                    for task in tasks:
                        task.cancel()
                    await asyncio.gather(*tasks, return_exceptions=True)
        except (OSError, WebSocketException, WebSocketDisconnect):
            pass
        finally:
            with suppress(RuntimeError, OSError, WebSocketDisconnect):
                await incoming.close()

    return app
