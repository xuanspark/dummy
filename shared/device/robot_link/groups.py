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


def group_command(row):
    if not isinstance(row, str) or any(c in row for c in "\r\n\x00"):
        raise ValueError("每次只允许一组示教数据")
    parts = [v.strip() for v in row.strip().removeprefix("&").split(",")]
    if len(parts) != 8:
        raise ValueError("请输入六轴角度、手爪动作（0关、1开、2夹持）和速度")
    action, amount, _ = hand_field(parts[6])
    if amount is not None:
        parts[6] = f"{action}:{amount}"
    for value, (low, high) in zip(parts[:6] + parts[7:], (*JOINT_LIMITS, (0.01, 100))):
        if not re.fullmatch(r"[+-]?[0-9]+(?:\.[0-9]+)?", value) or not low <= float(value) <= high:
            raise ValueError(f"组内数值必须在 {low}～{high} 之间")
    command = "&" + ",".join(parts)
    if len(command) > 110:
        raise ValueError("示教组过长，请减少小数位")
    return command


def check_group_ready(state):
    if not state.get("group8"):
        raise ValueError("当前主控不支持八字段示教组")
    nodes = state["nodes"]
    if (not state["connected"] or not state["enabled"] or not state["homed"]
            or state["active"] or state["queue"] or state["fault"] != "none"
            or (state["state"], state["teach_mode"]) not in {("NORMAL", "OFF"), ("TEACHING", "EDIT")}
            or [n["id"] for n in nodes] != list(range(1, 8))
            or any(not n["online"] or n["age_ms"] is None or n["age_ms"] > 250 for n in nodes)):
        raise ValueError("请确认七节点在线、已回 HOME，且处于空闲普通或编辑模式")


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
