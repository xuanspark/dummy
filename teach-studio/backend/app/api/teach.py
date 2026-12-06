"""程序管理、单点采集与任务提交。"""

from fastapi import APIRouter, Request

from app.schemas.teach import ControlBody, ProgramBody, RunBody, TeachBody


router = APIRouter(prefix="/api")


@router.get("/programs")
def list_programs(request: Request):
    return request.app.state.store.list_programs()


@router.post("/programs", status_code=201)
def create_program(body: ProgramBody, request: Request):
    return request.app.state.store.save_program(
        body.name, body.note, [point.model_dump() for point in body.points]
    )


@router.get("/programs/{program_id}")
def get_program(program_id: int, request: Request):
    return request.app.state.store.get_program(program_id)


@router.put("/programs/{program_id}")
def update_program(program_id: int, body: ProgramBody, request: Request):
    return request.app.state.store.save_program(
        body.name, body.note, [point.model_dump() for point in body.points],
        program_id, body.expected_revision,
    )


@router.post("/teach/mode")
def set_teach(body: TeachBody, request: Request):
    return request.app.state.runtime.set_teach(body.enabled)


@router.post("/programs/{program_id}/record")
def record_point(program_id: int, request: Request, include_hand: bool = True):
    runtime = request.app.state.runtime
    status = runtime.status()
    if not status.get("connected") or not status.get("teaching") or status.get("active_task_id"):
        raise ValueError("仅允许在有效示教状态下采集当前位置")
    store = request.app.state.store
    program = store.get_program(program_id)
    if include_hand and (status.get("hand_percent") is None or status.get("hand_calibrated") is False):
        raise ValueError("手爪反馈或标定无效，无法保存完整七通道示教点")
    point = {
        "joints_deg": status["joints_deg"],
        "hand_action": "percent" if include_hand else "none",
        "hand_percent": status["hand_percent"] if include_hand else 0,
        "kind": "manual",
        "speed": 5.0,
    }
    return store.save_program(
        program["name"], program["note"], [*program["points"], point],
        program_id, program["revision"],
    )


@router.post("/programs/{program_id}/run", status_code=202)
def run(program_id: int, body: RunBody, request: Request):
    snapshot = {
        "program": request.app.state.store.get_program(program_id),
        "options": body.model_dump(),
    }
    task_id = request.app.state.runtime.submit(snapshot)
    return {"task_id": task_id, "message": "任务已提交，请查询最终结果"}


@router.get("/tasks/{task_id}")
def get_task(task_id: str, request: Request):
    return request.app.state.store.get_task(task_id)


@router.get("/tasks")
def list_tasks(request: Request):
    return request.app.state.store.list_tasks()


@router.post("/tasks/{task_id}/control")
def control(task_id: str, body: ControlBody, request: Request):
    return request.app.state.runtime.control(task_id, body.command)
