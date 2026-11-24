"""示教网关入口；单工作进程运行，防止重复拥有任务执行权。"""

import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse

from app.api.settings import router as settings_router
from app.api.teach import router as teach_router
from app.config import Settings
from app.core.runtime import LocalRuntime
from app.core.store import Store


def create_app(settings=None):
    settings = settings or Settings.from_environment()

    @asynccontextmanager
    async def lifespan(application):
        store = Store(settings.database_path)
        if settings.runtime == "local_simulation":
            runtime = LocalRuntime(store)
        elif settings.runtime == "ros2":
            from app.core.ros_gateway import RosRuntime
            runtime = RosRuntime(store)
        else:
            raise ValueError("TEACH_RUNTIME 仅支持 local_simulation 或 ros2")
        store.recover()
        application.state.store = store
        application.state.runtime = runtime
        try:
            yield
        finally:
            await asyncio.to_thread(runtime.close)

    application = FastAPI(title="机械臂示教工作台", version="0.2.0", lifespan=lifespan)
    application.include_router(teach_router)
    application.include_router(settings_router)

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
        return {"ok": True, "version": "0.2.0", "runtime": request.app.state.runtime.mode}

    @application.get("/api/status")
    def status(request: Request):
        return request.app.state.runtime.status()

    @application.websocket("/ws/status")
    async def status_stream(socket: WebSocket):
        await socket.accept()
        try:
            while True:
                status = socket.app.state.runtime.status()
                task_id = status.get("active_task_id")
                task = await asyncio.to_thread(socket.app.state.store.get_task, task_id) if task_id else None
                await socket.send_json({"type": "status", "robot": status, "task": task})
                await asyncio.sleep(0.2)
        except WebSocketDisconnect:
            pass

    return application


app = create_app()
