"""示教子模式、七通道实测帧和固定工作起点。"""

import math
import re
from .groups import hand_field

HOME = (0, 0, 90, 0, 0, 0)


def target_mode(enabled, mode):
    target = mode if mode is not None else ("DRAG" if enabled else "OFF")
    if target not in ("OFF", "DRAG", "EDIT") or enabled != (target != "OFF"):
        raise ValueError("示教开关与子模式不一致")
    return target


def require_home(joints):
    if not isinstance(joints, (list, tuple)) or len(joints) != 6 or any(
            type(a) not in (float, int) or not math.isfinite(a) or abs(a - b) > 0.5 for a, b in zip(joints, HOME)):
        raise ValueError("示教起点必须为 HOME，请先执行回 HOME 并确认到位")


def check_start(state):
    if (not state.get("connected") or not state.get("enabled") or state.get("active_task_id")
            or state.get("active") or state.get("queue") or state.get("requires_review")
            or state.get("fault", "none") != "none" or state.get("state", "NORMAL") != "NORMAL"
            or state.get("teaching") or any(not n.get("online") for n in state.get("nodes", []))):
        raise ValueError("请先确认机械臂已连接、使能、空闲且无故障")
    require_home(state.get("joints_deg"))
    return {"ready": True, "simulation": state.get("simulation", False)}


def parse_point(lines):
    line = next((s for s in lines if s.startswith("TeachPoint OK ")), "")
    match = re.fullmatch(
        r"TeachPoint OK ((?:\S+ ){6})HAND:(\S+) HAND_VALID:([01]) SEQ:(\d+) MS:(\d+) TEACH_MODE:(DRAG|EDIT)"
        r"(?: ACTION:(\S+) H:(-1|[012]) SPEED:(\S+))?", line)
    if not match:
        raise ValueError("示教反馈字段不完整")
    joints = [float(v) for v in match[1].split()]
    valid = match[3] == "1"
    hand = float(match[2]) if valid else None
    if not all(map(math.isfinite, joints)) or (valid and not 0 <= hand <= 100) or (not valid and match[2] != "NA"):
        raise ValueError("示教反馈数值无效")
    extra = {}
    if match[7] is not None:
        action, amount, opening = hand_field(match[7]) if match[7] != "-1" else (-1, None, None)
        actual, speed = int(match[8]), float(match[9])
        if (not 0 < speed <= 100 or (not valid and (action, actual) != (-1, -1))
                or (opening is not None and (hand is None or abs(hand - opening) > 2))
                or (opening is None and action != actual and (action, actual) != (2, 0))):
            raise ValueError("手爪动作或速度反馈无效")
        extra = dict(hand_action_code=None if action < 0 else action, hand_amount=amount,
                     hand_state=None if actual < 0 else actual, speed=speed,
                     group=[*joints, match[7] if amount is not None else action, speed] if action >= 0 else None)
    return dict(**extra, joints_deg=joints, hand_percent=hand, hand_valid=valid, sample_seq=int(match[4]),
                sample_ms=int(match[5]), teach_mode=match[6], simulation=False)


def read_point(runtime, origin=False):
    state = runtime.status()
    if (not state.get("connected") or not state.get("teaching") or state.get("active_task_id")
            or state.get("active") or state.get("requires_review") or state.get("queue")
            or state.get("fault", "none") != "none" or state.get("state", "TEACHING") != "TEACHING"):
        raise ValueError("仅可在有效且空闲的示教状态读取示教点")
    point = runtime.device_operation("teach_point", {})
    if point["teach_mode"] != state.get("teach_mode"):
        raise ValueError("示教模式已变化，请重新读取")
    if origin:
        require_home(point["joints_deg"])
        if not point["hand_valid"]:
            raise ValueError("手爪反馈无效，不能建立七通道起点")
        return {**point, "measured_joints_deg": point["joints_deg"], "joints_deg": list(HOME)}
    return point
