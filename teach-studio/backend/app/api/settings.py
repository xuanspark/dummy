"""示教设置与软件关节限位。"""

from fastapi import APIRouter, Request
from robot_core.models import JOINT_LIMITS


router = APIRouter(prefix="/api/settings")


@router.get("")
def get_settings(request: Request):
    return request.app.state.store.get_settings()


@router.put("")
def save_settings(values: dict, request: Request):
    return request.app.state.store.save_settings(values)


@router.get("/limits")
def get_limits():
    return {"unit": "degree", "source": "software", "joints": JOINT_LIMITS}
