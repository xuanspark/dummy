"""一行一组；动作码和实际反馈分开，禁止把百分比转换成夹持意图。"""

import math
import re

JOINT_LIMITS = ((-170, 170), (-75, 90), (35, 180), (-180, 180), (-100, 100), (-180, 180))


def hand_field(field):
    if not re.fullmatch(r"(?:[01](?::[0-9]{1,3})?|2)", field):
        raise ValueError("手爪只能使用 0、1、2、0:关度 或 1:开度")
    action = int(field[0])
    amount = int(field[2:]) if ":" in field else None
    if amount is not None and amount > 100:
        raise ValueError("开度或关度应为 0～100 的整数")
    opening = None if amount is None else amount if action else 100 - amount
    return action, amount, opening


def _numeric(value, low=None, high=None):
    if not re.fullmatch(r"[+-]?(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)", value):
        return False
    number = float(value)
    return math.isfinite(number) and (low is None or low <= number <= high)


def motion_command(row, prefix):
    if not isinstance(row, str) or any(c in row for c in "\r\n\x00"):
        raise ValueError("每次只允许一组运动数据")
    text = row.strip()
    if text.startswith(prefix):
        text = text[1:]
    elif text.startswith(("&", "@", ">")):
        raise ValueError("运动命令前缀不正确")
    parts = [v.strip() for v in text.split(",")]
    if prefix == "@" and len(parts) != 7:
        raise ValueError("笛卡尔命令只支持七字段")
    if prefix == "&" and len(parts) not in (7, 8):
        raise ValueError("关节组命令需要七字段，或带手爪动作的八字段")
    if prefix == "&":
        for value, (low, high) in zip(parts[:6], JOINT_LIMITS):
            if not _numeric(value, low, high):
                raise ValueError(f"关节角必须在 {low}～{high} 之间")
    else:
        for value in parts[:6]:
            if not _numeric(value):
                raise ValueError("笛卡尔坐标和姿态必须是有限数字")
    if len(parts) == 8:
        action, amount, _ = hand_field(parts[6])
        if amount is not None:
            parts[6] = f"{action}:{amount}"
        speed = parts[7]
    else:
        speed = parts[6]
    if not _numeric(speed, 0.01, 100):
        raise ValueError("速度必须在 0.01～100 之间")
    command = prefix + ",".join(parts)
    if len(command) > 110:
        raise ValueError("运动命令过长，请减少小数位")
    return command


def group_command(row):
    return motion_command(row, "&")


def cartesian_command(row):
    return motion_command(row, "@")


def check_group_ready(state, require_hand=False):
    nodes = state["nodes"]
    required = [node for node in nodes if node["id"] <= 6]
    hand = next((node for node in nodes if node["id"] == 7), None)
    if (not state["connected"] or not state["enabled"] or not state["homed"]
            or state["active"] or state["queue"] or state["fault"] != "none"
            or (state["state"], state["teach_mode"]) not in {("NORMAL", "OFF"), ("TEACHING", "EDIT")}
            or [n["id"] for n in required] != list(range(1, 7))
            or any(not n["online"] or n["age_ms"] is None or n["age_ms"] > 250 for n in required)):
        raise ValueError("请确认六轴节点在线、已回 HOME，且处于空闲普通或编辑模式")
    if require_hand and (not state.get("group8") or not hand or not hand["online"]
                         or hand["age_ms"] is None or hand["age_ms"] > 250
                         or state.get("hand_feedback_reason") == "offline"):
        raise ValueError("手爪离线，当前仅支持六轴运动")


def check_hand_ready(state):
    hand = next((node for node in state.get("nodes", []) if node["id"] == 7), None)
    if not hand or not hand["online"] or hand["age_ms"] is None or hand["age_ms"] > 250:
        raise ValueError("手爪离线，手爪功能已禁用")


def hand_feedback(field):
    if field == "H:2":
        return 2, None
    match = re.fullmatch(r"H:([01]):([0-9]{1,3}\.[0-9]{2})", field)
    if not match or float(match[2]) > 100:
        raise ValueError("手爪比例反馈格式错误")
    amount = float(match[2])
    return int(match[1]), amount if match[1] == "1" else round(100 - amount, 2)


def group_result(command, lines, state):
    fields = command[1:].split(",")
    action, amount, opening = hand_field(fields[6])
    match = re.fullmatch(r"Move OK STATE:(NORMAL|TEACHING) ACTION:(\S+) (\S+)", lines[-1] if lines else "")
    if not match or match[1] != state["state"] or match[2] != fields[6]:
        raise ValueError("示教组完成回执与请求不符")
    actual, measured = hand_feedback(match[3])
    if opening is not None:
        percent = state["hand_percent"]
        if (actual != action or measured is None or abs(measured - opening) > 2
                or percent is None or not math.isfinite(percent) or abs(percent - opening) > 2):
            raise ValueError("手爪开度回读与目标不符")
    elif actual != action and (action, actual) != (2, 0):
        raise ValueError("手爪未达到动作要求")
    if len(state["joints_deg"]) != 6 or any(
            not math.isfinite(a) or abs(a - float(b)) > 0.5 for a, b in zip(state["joints_deg"], fields)):
        raise ValueError("组内关节未到位")
    return {"hand_action_code": action, "hand_amount": amount, "target_opening": opening,
            "hand_state": actual, "empty_grip": action == 2 and actual == 0}


def motion_result(command, lines, state):
    match = re.fullmatch(r"Move OK STATE:(NORMAL|TEACHING)", lines[-1] if lines else "")
    if not match or match[1] != state["state"]:
        raise ValueError("七字段运动完成回执与设备状态不符")
    return {"motion_type": "joint" if command.startswith("&") else "cartesian"}


def cartesian_result(command, lines, state):
    fields = command[1:].split(",")
    if len(fields) != 8:
        return motion_result(command, lines, state)
    action, amount, opening = hand_field(fields[6])
    match = re.fullmatch(r"Move OK STATE:(NORMAL|TEACHING) ACTION:(\S+) (\S+)", lines[-1] if lines else "")
    if not match or match[1] != state["state"] or match[2] != fields[6]:
        raise ValueError("笛卡尔联动完成回执与请求不符")
    actual, measured = hand_feedback(match[3])
    if opening is not None:
        percent = state["hand_percent"]
        if (actual != action or measured is None or abs(measured - opening) > 2
                or percent is None or not math.isfinite(percent) or abs(percent - opening) > 2):
            raise ValueError("手爪开度回读与目标不符")
    elif actual != action and (action, actual) != (2, 0):
        raise ValueError("手爪未达到动作要求")
    return {"motion_type": "cartesian", "hand_action_code": action, "hand_amount": amount,
            "target_opening": opening, "hand_state": actual, "empty_grip": action == 2 and actual == 0}
