"""REF 维护操作的就绪检查及多行回执核验，原始记录仍由串口层保存。"""

import math
import re


LIMIT_BOUNDS = {"ACC": (1 / 51200, 1000), "SPEED": (0, 30), "CURRENT": (0.001, 2)}
PID_FIELDS = ("KP", "KI", "KD", "KV")
RGB_COMMANDS = {"!RGB_ON", "!RGB_OFF", "!RGB_MODE", "!RGB_CUSTOM"}
MAINTENANCE = RGB_COMMANDS | {"#CMDMODE", "!HD_I", "#SETLIMIT", "#SETPID", "#OFFSET_J", "#REBOOT", "!CALIBRATION"}


def write_bounds(node, field):
    if field == "CURRENT" and node >= 4:
        return 0.001, 1.2
    return LIMIT_BOUNDS[field]


def check_maintenance_ready(state):
    if (not state["connected"] or state.get("requires_review") or state["enabled"] or state.get("hand_enabled")
            or state["state"] != "NORMAL" or state["fault"] != "none" or state["teaching"]
            or state["teach_mode"] != "OFF" or state.get("active_task_id") or state["active"] or state["queue"]):
        raise ValueError("维护操作需要设备已失能、未示教、无故障且任务和队列均为空")
    nodes = [node for node in state["nodes"] if node["id"] <= 6]
    if ([node["id"] for node in nodes] != list(range(1, 7))
            or any(not node["online"] or node["age_ms"] is None or node["age_ms"] > 250 for node in nodes)):
        raise ValueError("维护操作需要六轴节点在线且反馈年龄不超过 250 毫秒")


def check_parameter_reply(command, lines):
    """Validate the compact one-line PID and motion-limit responses."""
    name, *args = command.split()
    nodes = range(1, 8) if not args or args[0] == "all" else (int(args[0]),)
    fields = PID_FIELDS if name == "#GETPID" else LIMIT_BOUNDS
    expected = {(n, field) for n in nodes for field in (args[1:] or fields)}
    seen = set()
    seen_nodes = set()
    offline_nodes = set()

    def fail(reason):
        raise ValueError(f"{command} {reason}；原始回执：" + "；".join(lines))

    if name == "#GETPID":
        if not lines or not re.fullmatch(r"GetPid OK STATE:\S+", lines[-1]):
            fail("缺少有效的 PID 终止行")
        for line in lines[:-1]:
            header = re.fullmatch(r"J([1-7])\s+(OL|NL)(?:\s+(.*))?", line)
            if not header:
                fail("PID 节点行格式错误")
            node, status, payload = int(header[1]), header[2], header[3] or ""
            if node not in nodes or node in seen_nodes:
                fail(f"节点 J{node} 重复或与请求不符")
            seen_nodes.add(node)
            if status == "NL":
                if payload:
                    fail(f"离线节点 J{node} 不应包含 PID 参数")
                offline_nodes.add(node)
                continue
            tokens = payload.split()
            if not tokens or len(tokens) != len(set(tokens)):
                fail(f"节点 J{node} PID 参数为空或重复")
            for token in tokens:
                item = re.fullmatch(r"(KP|KI|KD|KV):(-?[0-9]+)", token)
                if not item or (node, item[1]) in seen or item[1] not in fields:
                    fail("PID 数据异常或重复")
                seen.add((node, item[1]))
    else:
        if (len(lines) < 2 or not re.fullmatch(r"GetLimit Begin STATE:\S+", lines[0])
                or lines[-1] != "GetLimit End"):
            fail("缺少有效的运动限制起止行")
        for line in lines[1:-1]:
            item = re.fullmatch(r"LIMIT NODE:([1-7])\s+(.+)", line)
            if not item:
                fail("运动限制节点行格式错误")
            node, payload = int(item[1]), item[2]
            if node not in nodes or node in seen_nodes:
                fail(f"节点 J{node} 重复或与请求不符")
            seen_nodes.add(node)
            if payload == "NL":
                offline_nodes.add(node)
                continue
            tokens = payload.split()
            if not tokens or len(tokens) != len(set(tokens)):
                fail(f"节点 J{node} 运动限制参数为空或重复")
            for token in tokens:
                value = re.fullmatch(r"(ACC|SPEED|CURRENT):([^/]+)/([^/]+)", token)
                if not value or (node, value[1]) in seen or value[1] not in fields:
                    fail("运动限制数据异常或重复")
                try:
                    valid = all(math.isfinite(float(part)) for part in (value[2], value[3]))
                except ValueError:
                    valid = False
                if not valid:
                    fail("运动限制配置值或生效值无效")
                seen.add((node, value[1]))
    if seen_nodes != set(nodes):
        fail("返回的节点不完整，或与请求不符")
    missing = expected - seen
    if missing and not all(node in offline_nodes for node, _ in missing):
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
