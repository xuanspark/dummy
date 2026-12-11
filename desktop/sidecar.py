"""供Tauri启动的Python侧车：页面与接口同源，不自动连接设备。"""

import argparse
import asyncio
from contextlib import asynccontextmanager, suppress
from datetime import datetime
import json
import os
from pathlib import Path
import secrets
import socket
import sys

from fastapi import FastAPI, Request, WebSocket
from fastapi.responses import JSONResponse, Response
from fastapi.staticfiles import StaticFiles


VERSION = "0.2.0"
ROOT = Path(__file__).resolve().parents[1]
HOP_HEADERS = {"connection", "keep-alive", "proxy-authenticate", "proxy-authorization", "te", "trailer", "transfer-encoding", "upgrade", "host", "content-length", "content-encoding"}


def origin(value):
    from desktop.service import backend_origin

    return backend_origin(value)


def parser():
    result = argparse.ArgumentParser(description="T3桌面Python侧车")
    result.add_argument("--edition", choices=("local", "ros2"), default="local")
    result.add_argument("--data-dir", type=Path, required=True)
    result.add_argument("--ready-file", type=Path, required=True)
    result.add_argument("--backend-url", type=origin)
    result.add_argument("--simulation", action="store_true")
    result.add_argument("--development", action="store_true", help="由Vite提供页面，不依赖发布版静态资源")
    result.add_argument("--development-origin", type=origin, help="只信任显式指定的本机Vite来源")
    result.add_argument("--port", type=int, default=0)
    return result


def frontend_path(edition):
    if getattr(sys, "frozen", False):
        return Path(getattr(sys, "_MEIPASS")) / "frontend" / edition
    return ROOT / ("host-pc" if edition == "local" else "teach-studio") / "frontend/dist"


def can_shutdown(status):
    if status.get("active") or status.get("active_task_id") or status.get("teaching"):
        return False
    operation = status.get("operation") or {}
    if operation.get("state") == "waiting" or status.get("requires_review"):
        return False
    # 显式模拟没有硬件队列；实机断开且串口未打开时也没有设备控制权。
    if status.get("simulation") is True:
        return True
    if status.get("connected") is False and status.get("port_open") is False:
        return True
    return (status.get("connected") is True and status.get("enabled") is False
            and status.get("active") is False and status.get("teaching") is False
            and status.get("queue") == 0)


def create_app(args, token, ready, publish):
    args.data_dir.mkdir(parents=True, exist_ok=True)
    development_origin = getattr(args, "development_origin", None)
    if development_origin:
        from urllib.parse import urlsplit

        if not getattr(args, "development", False) or urlsplit(development_origin).hostname != "127.0.0.1":
            raise ValueError("开发来源必须显式启用开发模式，并且仅允许127.0.0.1")
    if args.edition == "ros2" and not args.backend_url:
        raise ValueError("ROS入口需要指定已有ROS后端地址，不能静默启动模拟设备")
    if args.backend_url and args.simulation:
        raise ValueError("外部后端与本地模拟不能同时启用")

    if args.backend_url:
        app = FastAPI()
        previous_lifespan = app.router.lifespan_context
        app.state.external_backend = args.backend_url
    else:
        if not getattr(sys, "frozen", False):
            sys.path.insert(0, str(ROOT / "host-pc/backend"))
            sys.path.insert(0, str(ROOT / "shared/device"))
            sys.path.insert(0, str(ROOT / "teach-studio/ros2_ws/src/robot_core"))
        from app.config import Settings
        from app.main import create_app as backend_app

        app = backend_app(Settings(args.data_dir / "teach.db", "local_simulation" if args.simulation else "serial"))
        previous_lifespan = app.router.lifespan_context
        # 使用显式的打包资源目录，避免依赖当前工作目录。
        app.router.routes = [route for route in app.router.routes if getattr(route, "name", "") != "frontend"]

    @asynccontextmanager
    async def lifespan(application):
        from desktop.service import InstanceLock

        instance = InstanceLock(args.data_dir / "sidecar.lock")
        if not instance.acquire():
            raise RuntimeError("此数据目录的侧车已运行，请复用原会话")
        try:
            async with previous_lifespan(application):
                args.ready_file.parent.mkdir(parents=True, exist_ok=True)
                args.ready_file.write_text(json.dumps({**ready, "token": token}, ensure_ascii=False), encoding="utf-8")
                publish("ready", **ready)
                yield
            publish("stopped")
        finally:
            instance.close()

    app.router.lifespan_context = lifespan

    app.state.draining = False
    mutations = asyncio.Lock()

    @app.middleware("http")
    async def check_origin(request: Request, call_next):
        supplied = request.headers.get("origin")
        writing = request.method not in {"GET", "HEAD", "OPTIONS"}
        if writing and supplied and supplied not in {str(request.base_url).rstrip("/"), development_origin}:
            return JSONResponse({"detail": "拒绝来自其他页面的写入请求"}, status_code=403)
        if writing:
            # 退出检查与写请求串行，避免检查空闲后又接收新的运动任务。
            async with mutations:
                if app.state.draining:
                    return JSONResponse({"detail": "侧车正在退出，请重新打开窗口"}, status_code=503)
                return await call_next(request)
        return await call_next(request)

    class SocketOriginGuard:
        def __init__(self, application):
            self.application = application

        async def __call__(self, scope, receive, send):
            if scope["type"] == "websocket":
                headers = dict(scope.get("headers", []))
                supplied = headers.get(b"origin")
                expected = b"http://" + headers.get(b"host", b"")
                trusted = development_origin.encode("utf-8") if development_origin else None
                if supplied is not None and supplied not in {expected, trusted}:
                    await send({"type": "websocket.close", "code": 1008})
                    return
            await self.application(scope, receive, send)

    app.add_middleware(SocketOriginGuard)

    @app.get("/__desktop/health")
    def health(request: Request):
        if not secrets.compare_digest(request.headers.get("x-desktop-token", ""), token):
            return JSONResponse({"detail": "桌面会话不匹配"}, status_code=403)
        return ready

    @app.post("/__desktop/shutdown")
    def shutdown(request: Request):
        if not secrets.compare_digest(request.headers.get("x-desktop-token", ""), token):
            return JSONResponse({"detail": "桌面会话不匹配"}, status_code=403)
        # 代理不拥有外部设备任务，退出代理不会关闭远端后端。
        if not args.backend_url and not can_shutdown(request.app.state.runtime.status()):
            publish("shutdown_deferred")
            return JSONResponse({"detail": "设备任务或队列状态待确认，保留后台进程"}, status_code=409)
        request.app.state.server.should_exit = True
        request.app.state.draining = True
        return {"accepted": True}

    if args.backend_url:
        install_proxy(app, args.backend_url, development_origin)
    if not getattr(args, "development", False):
        assets = frontend_path(args.edition)
        if not (assets / "index.html").is_file():
            raise FileNotFoundError(f"未找到页面资源：{assets}，请先构建对应前端")
        app.mount("/", StaticFiles(directory=assets, html=True), name="desktop_frontend")
    return app


def install_proxy(app, backend, development_origin=None):
    """只转发已有接口，不在Windows中嵌入或伪造ROS运行库。"""
    import httpx
    import ssl
    from websockets.asyncio.client import connect

    previous_lifespan = app.router.lifespan_context

    @asynccontextmanager
    async def proxy_lifespan(application):
        # HTTP不使用TLS；避免为每条轮询同步扫描证书库。HTTPS仍使用默认完整校验。
        verify = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT) if backend.startswith("http://") else True
        async with httpx.AsyncClient(trust_env=False, timeout=110, verify=verify) as client:
            application.state.proxy_client = client
            async with previous_lifespan(application):
                yield

    app.router.lifespan_context = proxy_lifespan

    @app.api_route("/api/{path:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"])
    async def api_proxy(path: str, request: Request):
        headers = {key: value for key, value in request.headers.items() if key.lower() not in HOP_HEADERS}
        if "origin" in headers:
            # 写请求已通过本侧车的来源校验，上游看到的是受信任代理自身来源。
            headers["origin"] = backend
        try:
            response = await request.app.state.proxy_client.request(
                request.method, backend + request.url.path, params=list(request.query_params.multi_items()),
                headers=headers, content=await request.body())
            return Response(response.content, response.status_code,
                            {key: value for key, value in response.headers.items() if key.lower() not in HOP_HEADERS})
        except httpx.RequestError:
            return JSONResponse({"detail": "外部后端不可达，请检查ROS服务或连接地址"}, status_code=503)

    @app.websocket("/ws/{path:path}")
    async def socket_proxy(path: str, incoming: WebSocket):
        if incoming.headers.get("origin") not in {None, f"http://{incoming.headers.get('host')}", development_origin}:
            await incoming.close(code=1008)
            return
        target = backend.replace("https://", "wss://", 1).replace("http://", "ws://", 1) + incoming.url.path
        if incoming.url.query:
            target += "?" + incoming.url.query
        tasks = []
        try:
            async with connect(target, proxy=None, open_timeout=5) as outgoing:
                await incoming.accept()

                async def send():
                    async for value in outgoing:
                        if isinstance(value, bytes):
                            await incoming.send_bytes(value)
                        else:
                            await incoming.send_text(value)

                async def receive():
                    while True:
                        message = await incoming.receive()
                        if message["type"] == "websocket.disconnect":
                            return
                        payload = message.get("text")
                        if payload is None:
                            payload = message.get("bytes")
                        if payload is None:
                            raise ValueError("收到的 WebSocket 消息缺少文本或二进制内容")
                        await outgoing.send(payload)

                tasks = [asyncio.create_task(send()), asyncio.create_task(receive())]
                done, _ = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
                for task in done:
                    task.result()
        except Exception:
            with suppress(Exception):
                await incoming.close(code=1011)
        finally:
            for task in tasks:
                task.cancel()
            await asyncio.gather(*tasks, return_exceptions=True)


def main():
    args = parser().parse_args()
    if not 0 <= args.port <= 65535:
        raise ValueError("端口必须位于0至65535之间")
    if not getattr(sys, "frozen", False):
        sys.path.insert(0, str(ROOT / "teach-studio/scripts"))
    from desktop.resources import cpu_limit
    import uvicorn

    kernel, job = cpu_limit()
    args.data_dir.mkdir(parents=True, exist_ok=True)
    token = secrets.token_hex(32)
    listener = socket.socket()
    listener.bind(("127.0.0.1", args.port))
    listener.listen(128)
    ready = {"application": "t3-sidecar", "version": VERSION, "pid": os.getpid(),
             "edition": args.edition, "url": f"http://127.0.0.1:{listener.getsockname()[1]}",
             "backend_url": args.backend_url, "cpu_limit_inherited": job is None,
             "mode": "proxy" if args.backend_url else "local_simulation" if args.simulation else "serial"}

    def publish(event, **fields):
        with (args.data_dir / "desktop.jsonl").open("a", encoding="utf-8") as output:
            output.write(json.dumps({"at": datetime.now().astimezone().isoformat(), "event": event, **fields}, ensure_ascii=False) + "\n")

    try:
        app = create_app(args, token, ready, publish)
        server = uvicorn.Server(uvicorn.Config(app, loop="asyncio", http="h11", ws="websockets-sansio",
                                               lifespan="on", access_log=False, log_level="warning"))
        app.state.server = server
        server.run(sockets=[listener])
    except Exception:
        import traceback

        publish("startup_failed", detail=traceback.format_exc())
        raise
    finally:
        listener.close()
        if kernel and job:
            kernel.CloseHandle(job)


if __name__ == "__main__":
    main()
