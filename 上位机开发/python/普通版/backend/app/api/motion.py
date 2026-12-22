"""单点运动也经同一任务调度入口，避免绕过互斥与日志。"""

from fastapi import APIRouter, Request

from app.schemas.teach import PointBody


router = APIRouter(prefix="/api")


@router.post("/motion/jog", status_code=202)
def jog(body: PointBody, request: Request):
    return request.app.state.runtime.jog(body.model_dump())


@router.post("/motion", status_code=202)
def move(body: PointBody, request: Request):
    point = body.model_dump()
    point["speed"] = min(point["speed"], request.app.state.store.get_settings()["edit_speed_limit"])
    task_id = request.app.state.runtime.submit({
        "program": {"name": "单点运动", "points": [point]},
        "options": {"loops": 1, "speed_scale": 1.0, "start_index": 0},
    })
    return {"task_id": task_id, "message": "单点运动已提交"}
