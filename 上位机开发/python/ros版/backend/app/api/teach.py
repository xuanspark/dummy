"""程序管理、单点采集与任务提交。"""

from fastapi import APIRouter, Request
from robot_link.teaching import check_start, read_point, target_mode

from app.schemas.teach import ControlBody, ProgramBody, RunBody, TeachBody


router = APIRouter(prefix="/api")


@router.get("/programs")
def list_programs(request: Request):
    return request.app.state.store.list_programs()


@router.post("/programs", status_code=201)
def create_program(body: ProgramBody, request: Request):
    return request.app.state.store.save_program(
        body.name, body.note, [point.model_dump() for point in body.points],
        program_speed=body.program_speed,
    )


@router.get("/programs/{program_id}")
def get_program(program_id: int, request: Request):
    return request.app.state.store.get_program(program_id)


@router.put("/programs/{program_id}")
def update_program(program_id: int, body: ProgramBody, request: Request):
    return request.app.state.store.save_program(
        body.name, body.note, [point.model_dump() for point in body.points],
        program_id, body.expected_revision, body.program_speed,
    )


@router.delete("/programs/{program_id}")
def delete_program(program_id: int, request: Request):
    status = request.app.state.runtime.status()
    if status.get("active_task_id") or status.get("active") or status.get("queue"):
        raise ValueError("任务执行、设备运动或队列未清空时不能删除程序")
    return request.app.state.store.delete_program(program_id)


@router.post("/teach/prepare")
def prepare(request: Request):
    runtime = request.app.state.runtime
    state = runtime.status()
    if state.get("active_task_id") or state.get("requires_review"):
        raise ValueError("请先核对设备状态并结束当前任务")
    if runtime.mode == "local_simulation":
        return check_start(state)
    return runtime.device_operation("teach_prepare", {})


@router.get("/teach/point")
def point(request: Request):
    return read_point(request.app.state.runtime)


@router.post("/teach/origin")
def origin(request: Request):
    return read_point(request.app.state.runtime, origin=True)


@router.post("/teach/mode")
def set_teach(body: TeachBody, request: Request):
    runtime = request.app.state.runtime
    target = target_mode(body.enabled, body.mode)
    if target == "DRAG" and not body.supported_by_operator:
        if body.mode or runtime.status().get("simulation") is not True:
            raise ValueError("请先扶稳机械臂并确认，再开始拖动示教")
    if runtime.mode != "local_simulation":
        return runtime.set_teach(body.enabled, body.mode, body.supported_by_operator)
    return runtime.set_teach(body.enabled, body.mode)


@router.post("/programs/{program_id}/record")
def record_point(program_id: int, request: Request, include_hand: bool = True):
    runtime = request.app.state.runtime
    status = runtime.status()
    if not status.get("connected") or not status.get("teaching") or status.get("active_task_id"):
        raise ValueError("仅允许在有效示教状态下采集当前位置")
    store = request.app.state.store
    program = store.get_program(program_id)
    if status.get("teach_mode") == "EDIT":
        raise ValueError("编辑示教请手动添加点位")
    if status.get("teach_point_supported"):
        sample = read_point(runtime)
        if sample["teach_mode"] != "DRAG" or (include_hand and not sample["hand_valid"]):
            raise ValueError("拖动示教反馈无效")
        status = {**status, "joints_deg": sample["joints_deg"],
                  "hand_percent": sample["hand_percent"] if status.get("hand_percent") is not None else None}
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
        program_id, program["revision"], program["program_speed"],
    )


@router.post("/programs/{program_id}/run", status_code=202)
def run(program_id: int, body: RunBody, request: Request):
    program = request.app.state.store.get_program(program_id)
    options = body.model_dump()
    if options["program_speed"] is None:
        options["program_speed"] = program["program_speed"]
    snapshot = {
        "program": program,
        "options": options,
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
