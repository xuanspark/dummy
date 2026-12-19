"""REF 维护操作的就绪检查及多行回执核验，原始记录仍由串口层保存。"""

import math
import re


LIMIT_BOUNDS = {"ACC": (1 / 51200, 1000), "SPEED": (0, 30), "CURRENT": (0.001, 2)}
PID_FIELDS = ("KP", "KI", "KD", "KV")
RGB_COMMANDS = {"!RGB_ON", "!RGB_OFF", "!RGB_MODE", "!RGB_CUSTOM"}
MAINTENANCE = RGB_COMMANDS | {"#CMDMODE", "!HD_I", "#SETLIMIT", "#SETPID", "#OFFSET_J", "#REBOOT"}


def write_bounds(node, field):
    if field == "CURRENT" and node >= 4:
        return 0.001, 1.2
    return LIMIT_BOUNDS[field]


def check_maintenance_ready(state):
    if (not state["connected"] or state.get("requires_review") or state["enabled"] or state.get("hand_enabled")
            or state["state"] != "NORMAL" or state["fault"] != "none" or state["teaching"]
            or state["teach_mode"] != "OFF" or state.get("active_task_id") or state["active"] or state["queue"]):
        raise ValueError("维护操作需要设备已失能、未示教、无故障且任务和队列均为空")
    nodes = state["nodes"]
    if ([node["id"] for node in nodes] != list(range(1, 8))
            or any(not node["online"] or node["age_ms"] is None or node["age_ms"] > 250 for node in nodes)):
        raise ValueError("维护操作需要七节点均在线且反馈年龄不超过 250 毫秒")


def check_parameter_reply(command, lines):
    """固件即使丢失部分 PID 也会以 OK 结尾，按请求核对节点、字段和终止行。"""
    name, *args = command.split()
    nodes = range(1, 8) if not args or args[0] == "all" else (int(args[0]),)
    fields = PID_FIELDS if name == "#GETPID" else LIMIT_BOUNDS
    expected = {(n, field) for n in nodes for field in (args[1:] or fields)}
    seen = set()

    def fail(reason):
        raise ValueError(f"{command} {reason}；原始回执：" + "；".join(lines))

    if name == "#GETPID":
        if not lines or not re.fullmatch(r"GetPid OK STATE:\S+", lines[-1]):
            fail("缺少有效的 PID 终止行")
        node = None
        headers = set()
        for line in lines[:-1]:
            header = re.fullmatch(r"J([1-7])\s+(OL|NL):", line)
            if header:
                node = int(header[1])
                if header[2] != "OL" or node not in nodes or node in headers:
                    fail(f"节点 J{node} 离线、重复或与请求不符")
                headers.add(node)
                continue
            item = re.fullmatch(r"(KP|KI|KD|KV):(-?[0-9]+)", line)
            if not item or (node, item[1]) in seen:
                fail("PID 数据异常或重复")
            seen.add((node, item[1]))
    else:
        if (len(lines) < 2 or not re.fullmatch(r"GetLimit Begin STATE:\S+", lines[0])
                or lines[-1] != "GetLimit End"):
            fail("缺少有效的运动限制起止行")
        for line in lines[1:-1]:
            item = re.fullmatch(r"LIMIT NODE:([1-7]) (ACC|SPEED|CURRENT):(\S+) APPLIED:(\S+)", line)
            if not item or (int(item[1]), item[2]) in seen:
                fail("运动限制数据异常或重复")
            try:
                valid = all(math.isfinite(float(value)) for value in (item[3], item[4]))
            except ValueError:
                valid = False
            if not valid:
                fail("运动限制配置值或生效值无效")
            seen.add((int(item[1]), item[2]))
    if seen != expected:
        fail("返回的节点或参数不完整，或与请求不符")


def check_rgb_reply(command, state):
    name, *args = command.split()
    if name in ("!RGB_ON", "!RGB_OFF"):
        if state["rgb_enabled"] is not (name == "!RGB_ON"):
            raise ValueError("灯光开关已应答，但主控开关状态回读未通过核验")
    else:
        expected = 8 if name == "!RGB_CUSTOM" else int(args[0])
        if state["rgb_mode"] != expected:
            raise ValueError(f"灯效设置已应答，但主控未回读到模式 {expected}")
    return {"rgb_enabled": state["rgb_enabled"], "rgb_mode": state["rgb_mode"],
            "message": "已核对自定义模式，实际颜色需现场确认" if name == "!RGB_CUSTOM" else "灯光设置已通过主控回读核验"}
