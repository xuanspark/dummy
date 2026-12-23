"""普通版示教工作台入口；单工作进程运行，防止重复拥有任务执行权。"""

import asyncio
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Body, FastAPI, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from app.api.settings import router as settings_router
from app.api.motion import router as motion_router
from app.api.teach import router as teach_router
from app.config import Settings
from app.core.runtime import LocalRuntime
from app.core.store import Store
from robot_link.api import router as device_router
from robot_link.events import DeviceLogStream


def create_app(settings=None, *, serve_frontend=True, log_export_directory=None):
    settings = settings or Settings.from_environment()

    @asynccontextmanager
    async def lifespan(application):
        store = Store(settings.database_path)
        if settings.runtime not in ("local_simulation", "serial"):
            raise ValueError("普通版仅支持 serial 实机模式或显式 local_simulation 模式")
        loop = asyncio.get_running_loop()
        listeners = application.state.listeners = set()

        def publish():
            for event in listeners:
                event.set()

        runtime = LocalRuntime(store, settings.runtime, notify=lambda: loop.call_soon_threadsafe(publish))
        store.recover()
        application.state.store = store
        application.state.runtime = runtime
        try:
            yield
        finally:
            await asyncio.to_thread(runtime.close)

    application = FastAPI(title="机械臂普通版工作台", version="3.1.10", lifespan=lifespan)
    application.include_router(teach_router)
    application.include_router(settings_router)
    application.include_router(motion_router)
    application.include_router(device_router)

    @application.exception_handler(ConnectionError)
    async def connection_error(request, exc):
        return JSONResponse(status_code=503, content={"detail": str(exc)})

    @application.exception_handler(ValueError)
    async def invalid_request(request, exc):
        return JSONResponse(status_code=422, content={"detail": str(exc)})

    @application.exception_handler(KeyError)
    async def missing_record(request, exc):
        return JSONResponse(status_code=404, content={"detail": str(exc.args[0])})

    @application.exception_handler(TimeoutError)
    async def timeout(request, exc):
        return JSONResponse(status_code=503, content={"detail": str(exc)})

    @application.get("/api/health")
    def health(request: Request):
        return {"ok": True, "version": application.version, "runtime": request.app.state.runtime.mode}

    @application.get("/api/status")
    def status(request: Request):
        return request.app.state.runtime.status()

    @application.post("/api/logs/export")
    def export_logs(payload: dict = Body(...)):
        filename = Path(str(payload.get("filename", ""))).name
        content = payload.get("content")
        if not filename.endswith(".txt") or not filename or not isinstance(content, str):
            raise ValueError("日志文件名或内容无效")
        directory = log_export_directory or settings.database_path.parent / "logs"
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

    @application.websocket("/ws/status")
    async def status_stream(socket: WebSocket):
        await socket.accept()
        logs = DeviceLogStream()
        changed = asyncio.Event()
        listeners = socket.app.state.listeners
        listeners.add(changed)
        try:
            while True:
                changed.clear()
                status = socket.app.state.runtime.status()
                task_id = status.get("active_task_id")
                task = await asyncio.to_thread(socket.app.state.store.get_task, task_id) if task_id else None
                packet = {"type": "status", "robot": status, "task": task}
                batch = logs.poll(socket.app.state.runtime, status)
                if batch is not None:
                    packet["logs"] = batch
                await socket.send_json(packet)
                # 合并慢客户端积压通知；静止时保留任务、日志和断线心跳。
                try:
                    await asyncio.wait_for(changed.wait(), timeout=0.2)
                except asyncio.TimeoutError:
                    pass
        except WebSocketDisconnect:
            pass
        finally:
            listeners.discard(changed)
            logs.close()

    frontend_dist = Path(__file__).resolve().parents[2] / "frontend" / "dist"
    if serve_frontend and frontend_dist.is_dir():
        application.mount("/", StaticFiles(directory=frontend_dist, html=True), name="frontend")
    return application


app = create_app()
