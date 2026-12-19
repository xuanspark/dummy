"""示教网关入口；单工作进程运行，防止重复拥有任务执行权。"""

import asyncio
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request, WebSocket, WebSocketDisconnect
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


def create_app(settings=None):
    settings = settings or Settings.from_environment()

    @asynccontextmanager
    async def lifespan(application):
        store = Store(settings.database_path)
        if settings.runtime == "local_simulation" and settings.allow_test_runtime:
            runtime = LocalRuntime(store)
        elif settings.runtime in ("ros2", "ros2_embedded"):
            try:
                from app.core.ros_gateway import RosRuntime
            except ModuleNotFoundError as exc:
                raise RuntimeError("论文版需要 ROS 2 运行库及已编译的消息接口，请按启动说明配置环境") from exc
            runtime = RosRuntime(store, embedded=settings.runtime == "ros2_embedded")
        else:
            raise ValueError("论文版正式入口仅支持 ros2 或 ros2_embedded；本地模拟仅供自动化测试注入")
        store.recover()
        application.state.store = store
        application.state.runtime = runtime
        try:
            yield
        finally:
            await asyncio.to_thread(runtime.close)

    application = FastAPI(title="机械臂示教工作台", version="2.0.0", lifespan=lifespan)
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

    @application.websocket("/ws/status")
    async def status_stream(socket: WebSocket):
        await socket.accept()
        logs = DeviceLogStream()
        try:
            while True:
                status = socket.app.state.runtime.status()
                task_id = status.get("active_task_id")
                task = await asyncio.to_thread(socket.app.state.store.get_task, task_id) if task_id else None
                packet = {"type": "status", "robot": status, "task": task}
                batch = logs.poll(socket.app.state.runtime, status)
                if batch is not None:
                    packet["logs"] = batch
                await socket.send_json(packet)
                await asyncio.sleep(0.2)
        except WebSocketDisconnect:
            pass
        finally:
            logs.close()

    root = Path(__file__).resolve().parents[2]
    frontend = root / "前端"
    if not frontend.is_dir():
        frontend = root / "frontend"
    frontend_dist = frontend / "dist"
    if frontend_dist.is_dir():
        application.mount("/", StaticFiles(directory=frontend_dist, html=True), name="frontend")
    return application


app = create_app()
