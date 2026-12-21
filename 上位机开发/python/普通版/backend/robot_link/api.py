"""两版共用设备接口，ROS 2 版由运行器转发到驱动服务。"""

from fastapi import APIRouter, Request
from pydantic import BaseModel, ConfigDict

from .catalog import command_catalog


router = APIRouter(prefix="/api/device")


@router.get("/commands")
def commands():
    return command_catalog()


class ConnectionBody(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    port: str
    baudrate: int = 115200


class CommandBody(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    command: str
    confirmed: bool = False


@router.get("/ports")
def ports(request: Request):
    return request.app.state.runtime.device_operation("ports", {})


@router.post("/connect")
def connect(body: ConnectionBody, request: Request):
    return request.app.state.runtime.device_operation("connect", body.model_dump())


@router.post("/disconnect")
def disconnect(request: Request):
    return request.app.state.runtime.device_operation("disconnect", {})


@router.post("/command")
def command(body: CommandBody, request: Request):
    if body.command.strip().upper() in {"!TEACH_ON", "!TEACH_DRAG"}:
        raise ValueError("请从示教页面进入拖动示教，核验 HOME 并确认已扶稳")
    if not body.command.startswith("#GET") and body.command.split()[0:1] not in (["#STATUS"], ["#ONLINE"], ["#TEACH_POINT"]) and not body.confirmed:
        raise ValueError("请先确认现场准备情况，再发送设备控制指令")
    return request.app.state.runtime.device_operation("command", {"command": body.command})


@router.get("/logs")
def logs(request: Request, after: int = 0):
    return request.app.state.runtime.device_operation("logs", {"after": max(0, after)})
