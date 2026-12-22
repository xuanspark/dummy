"""七通道设备适配；连接仅查询状态，运动必须显式提交。"""

from datetime import datetime
from collections.abc import Callable
import math
import os
from pathlib import Path
import re
import threading
import time

from serial.tools import list_ports

from .transport import SerialLink
from .teaching import check_start, parse_point, require_home, target_mode
from .interfaces import DeviceTransport
from .groups import (
    JOINT_LIMITS, cartesian_command, check_group_ready, check_hand_ready,
    group_command, group_result, hand_feedback, motion_result,
)
from .maintenance import (
    LIMIT_BOUNDS, MAINTENANCE, PID_FIELDS, RGB_COMMANDS,
    check_maintenance_ready, check_parameter_reply, check_rgb_reply, write_bounds,
)


LONG_COMMANDS = {"!START", "!HOME", "!RESET", "!CLOSE", "!HD_O", "!HD_C", "!HD_POS", "!TEACH_OFF", "!CALIBRATION"}
NO_ARGS = {"!START", "!HOME", "!RESET", "!CLOSE", "!STOP", "!PAUSE", "!RESUME", "!TEACH_ON", "!TEACH_OFF", "!HD_O", "!HD_C", "!HD_EN", "!HD_DIS", "!DISABLE", "!RGB_ON", "!RGB_OFF", "!HD_ZERO", "!CALIBRATION"}
NO_ARGS.update({"!TEACH_DRAG", "!TEACH_EDIT"})
QUERIES = {"#STATUS", "#TEACH_POINT", "#GETJPOS", "#GETLPOS", "#GETSPEED", "#GETCMDMODE", "#ONLINE", "#GETLIMIT", "#GETPID"}


def failure_requires_review(error):
    """设备明确拒绝且未接受的命令不会留下运动结果，不应锁住后续命令。"""
    text = str(error)
    if "Command Error:" in text and "Accepted" not in text and "Task Executing" not in text:
        return False
    return True


def parse_diagnostics(lines):
    """保留节点在线信息和主控故障原文；离线哨兵值不作为有效反馈年龄。"""
    nodes = []
    for line in lines:
        match = re.match(r"(?:J|HD)\[(\d)\]\s+(OL|NL)\b(.*)", line)
        if not match:
            continue
        node, online, detail = match.groups()
        age = re.search(r"\bage=(\d+)ms", detail)
        angle = re.search(r"\bangle=([-+\d.]+)", detail)
        nodes.append({"id": int(node), "online": online == "OL",
                      "age_ms": int(age[1]) if age and int(age[1]) < 0xffffffff else None,
                      "angle_deg": float(angle[1]) if angle else None,
                      "finished": bool(re.search(r"\bfinished=1\b", detail)),
                      "stalled": bool(re.search(r"\bstalled=1\b", detail)),
                      "expected_stall": bool(re.search(r"\bexpected_stall=1\b", detail))})
    fault_line = next((line for line in lines if line.startswith("FAULT:")), "")
    fault = {}
    for key, value in re.findall(r"(\w+):([^\s]+)", fault_line):
        fault[key.lower()] = value
    return {"nodes": sorted(nodes, key=lambda node: node["id"]),
            "fault_detail": fault, "fault_raw": fault_line}


def finite(value, minimum, maximum):
    try:
        number = float(value)
    except (TypeError, ValueError):
        raise ValueError("请输入有效数字") from None
    if not math.isfinite(number) or not minimum <= number <= maximum:
        raise ValueError(f"数值必须在 {minimum}～{maximum} 之间")
    return number


def unsigned(token, minimum, maximum):
    # 主控整数字段只解析 ASCII 十进制数字，1.0、+1、1e0 不能按整数下发。
    if not re.fullmatch(r"[0-9]+", token) or not minimum <= int(token) <= maximum:
        raise ValueError(f"此参数必须是 {minimum}～{maximum} 之间的十进制非负整数")


def validate_command(command):
    if not isinstance(command, str) or not command.strip() or any(c in command for c in "\r\n\x00"):
        raise ValueError("每次只能发送一条非空命令")
    command = command.strip()
    if len(command) > 127 or any(ord(c) < 32 or ord(c) > 126 for c in command):
        raise ValueError("命令必须是单行 ASCII 字符，长度不超过 127")
    if command.startswith("&"):
        return group_command(command)
    if command.startswith("@"):
        return cartesian_command(command)
    tokens = command.split()
    name, arguments = tokens[0], tokens[1:]
    if name in NO_ARGS:
        if arguments:
            raise ValueError("此命令不接受参数")
    elif name in QUERIES:
        if name in {"#ONLINE", "#GETLIMIT", "#GETPID"}:
            if name == "#ONLINE" and arguments in (["all"], ["ALL"]):
                return "#ONLINE"
            if arguments and arguments[0] != "all":
                unsigned(arguments[0], 1, 7)
            parameters = LIMIT_BOUNDS if name == "#GETLIMIT" else PID_FIELDS if name == "#GETPID" else ()
            if len(arguments) > 2 or (len(arguments) == 2 and (arguments[0] == "all" or arguments[1] not in parameters)):
                raise ValueError("查询参数无效")
        elif arguments:
            raise ValueError("此查询不接受参数")
    elif name in {"!HD_POS", "!HD_I", "!RGB_MODE", "#CMDMODE"}:
        if len(arguments) != 1:
            raise ValueError("此命令需要一个参数")
        low, high = {"!HD_POS": (0, 100), "!HD_I": (0.01, 1.2), "!RGB_MODE": (0, 11), "#CMDMODE": (1, 4)}[name]
        if name == "!HD_I":
            finite(arguments[0], low, high)
        else:
            unsigned(arguments[0], low, high)
    elif name == "!RGB_CUSTOM":
        if len(arguments) != 3:
            raise ValueError("RGB 需要三个 0～255 的整数")
        for value in arguments:
            unsigned(value, 0, 255)
    elif name in {"#SETLIMIT", "#SETPID"}:
        if len(arguments) < 3:
            raise ValueError("请指定节点 1～7 及参数")
        unsigned(arguments[0], 1, 7)
        fields = LIMIT_BOUNDS if name == "#SETLIMIT" else PID_FIELDS
        if arguments[1] in fields:
            if len(arguments) != 3:
                raise ValueError("单参数写入需要一个值")
            values = [(arguments[1], arguments[2])]
        else:
            if len(arguments) != len(fields) + 1:
                raise ValueError("整组参数数量不正确")
            values = zip(fields, arguments[1:])
        for field, value in values:
            if name == "#SETPID":
                unsigned(value, 0, 5000)
            else:
                finite(value, *write_bounds(int(arguments[0]), field))
    elif name in {"#OFFSET_J", "#REBOOT"}:
        valid_all = (name == "#REBOOT" and not arguments) or (name == "#OFFSET_J" and arguments == ["all"])
        if not valid_all:
            if len(arguments) != 1:
                raise ValueError("节点编号不正确")
            unsigned(arguments[0], 0 if name == "#REBOOT" else 1, 7)
    else:
        raise ValueError("此命令尚未开放，请使用界面提供的指令")
    return command


class SerialRobot:
    def __init__(self, log_folder, link_factory: Callable[..., DeviceTransport] = SerialLink):
        self.folder = Path(log_folder)
        self.link_factory = link_factory
        self.link: DeviceTransport | None = None
        self.lock = threading.RLock()
        self.operation_lock = threading.Lock()
        self.jog_lock = threading.Lock()
        self.jog_item = None
        self.refresh_lock = threading.RLock()
        self.stop_event = threading.Event()
        self.reference = False
        self.review_required = False
        self.reconnect_required = False
        self.current = {"simulation": False, "connected": False, "enabled": False, "homed": False, "teaching": False, "active": False, "joints_deg": [0, 0, 90, 0, 0, 0], "hand_percent": None, "hand_raw_deg": None, "fault": "unknown", "queue": None}
        self.last_update = 0
        self.pending_operations = {}
        self.operation_counter = 0
        self.last_operation = None
        self.worker = threading.Thread(target=self._poll, daemon=True, name="t3-device-status")
        self.worker.start()

    def snapshot(self):
        with self.lock:
            age = time.monotonic() - self.last_update if self.last_update else None
            operation = next(iter(self.pending_operations.values()), self.last_operation)
            if operation:
                operation = dict(operation)
                if operation["state"] == "waiting":
                    operation["elapsed_s"] = round(time.monotonic() - operation["started_monotonic"], 2)
                operation.pop("started_monotonic", None)
            connected = bool(self.link and not self.link.error and not self.reconnect_required
                             and age is not None and age < 3)
            return {**self.current, "connected": connected, "port_open": bool(self.link),
                    "status_age_ms": int(age * 1000) if age is not None else None,
                    "hand_reference": self.reference, "requires_review": self.review_required,
                    "requires_reconnect": self.reconnect_required, "operation": operation,
                    "log_session_id": getattr(self.link, "session_id", None)}

    def _begin_operation(self, command, request_id=None):
        with self.lock:
            self.operation_counter += 1
            identifier = self.operation_counter
            self.pending_operations[identifier] = {
                "command": command, "request_id": request_id, "state": "waiting",
                "started_at": datetime.now().astimezone().isoformat(),
                "started_monotonic": time.monotonic(), "elapsed_s": 0,
            }
        return identifier

    def _finish_operation(self, identifier, succeeded, error=None, *, verified=True):
        with self.lock:
            operation = self.pending_operations.pop(identifier)
            state = "succeeded" if succeeded else "failed"
            operation.update(state=state if verified else "unverified", error=error,
                             elapsed_s=round(time.monotonic() - operation["started_monotonic"], 2),
                             ended_at=datetime.now().astimezone().isoformat())
            self.last_operation = operation

    @staticmethod
    def ports():
        configured = {
            value.strip()
            for value in os.environ.get("TEACH_SERIAL_PORT", "").split(",")
            if value.strip()
        }
        ports = []
        hidden_count = 0
        discovered = set()
        identity_fields = ("vid", "pid", "serial_number", "manufacturer", "product", "location", "hwid")

        for info in list_ports.comports():
            device = str(getattr(info, "device", "") or "").strip()
            if not device:
                continue
            discovered.add(device)
            description = str(getattr(info, "description", "") or "").strip()
            if description.lower() == "n/a":
                description = ""
            values = {
                field: getattr(info, field, None)
                for field in identity_fields
            }
            values = {
                field: None if str(value).strip().lower() == "n/a" else value
                for field, value in values.items()
            }
            has_identity = bool(description or any(value not in (None, "", "n/a") for value in values.values()))
            usb_path = bool(re.search(r"(?:^COM\d+$|/dev/tty(?:USB|ACM)\d+$)", device, re.IGNORECASE))
            target = device in configured
            if not (target or has_identity or usb_path):
                hidden_count += 1
                continue
            ports.append({
                "device": device,
                "description": description,
                "vid": values["vid"],
                "pid": values["pid"],
                "serial_number": values["serial_number"],
                "manufacturer": values["manufacturer"],
                "product": values["product"],
                "location": values["location"],
                "hwid": values["hwid"],
                "configured": target,
                "identified": has_identity or usb_path,
                "available": True,
            })

        for device in sorted(configured - discovered):
            ports.append({
                "device": device,
                "description": "已配置目标端口，等待设备出现",
                "vid": None,
                "pid": None,
                "serial_number": None,
                "manufacturer": None,
                "product": None,
                "location": None,
                "hwid": None,
                "configured": True,
                "identified": True,
                "available": False,
            })

        ports.sort(key=lambda item: (not item["configured"], not item["available"], item["device"]))
        return {
            "ports": ports,
            "hidden_count": hidden_count,
            "configured_ports": sorted(configured),
        }

    def connect(self, port, baudrate=115200):
        if not isinstance(port, str) or not port.strip() or len(port) > 160:
            raise ValueError("请选择有效的串口")
        if type(baudrate) is not int or baudrate <= 0:
            raise ValueError("波特率请输入大于0的整数")
        with self.operation_lock:
            if self.link:
                raise ValueError("已持有串口连接，请先断开")
            folder = self.folder / datetime.now().strftime("session_%Y%m%d_%H%M%S_%f")
            self.link = self.link_factory(port.strip(), baudrate, folder)
            self.reference = False
            self.reconnect_required = False
            try:
                self.refresh()
            except Exception:
                self.link.close()
                self.link = None
                raise
            with self.lock:
                self.review_required = False
                self.last_operation = None
                self.current.update(port=port, baudrate=baudrate, log_directory=str(folder.resolve()))
            return {"message": "串口连接成功，已回读设备状态", "status": self.snapshot()}

    def disconnect(self):
        with self.operation_lock:
            state = self.snapshot()
            if state["connected"] and (state["teaching"] or state["active"] or state.get("queue")):
                raise ValueError("设备仍在示教或执行任务，请先完成收尾再断开")
            if self.link:
                with self.refresh_lock:
                    self.link.close()
                    self.link = None
            self.last_update = 0
            self.reference = False
            return {"message": "串口已断开"}

    def refresh(self):
        with self.refresh_lock:
            return self._refresh()

    def _refresh(self):
        link = self.link
        if not link:
            raise ConnectionError("请先连接机械臂串口")
        if self.reconnect_required:
            raise ConnectionError("主控重启已应答，请断开并重新连接后核验")
        position = link.request("#GETJPOS", timeout=2, source="poll")
        status = link.request("#STATUS", timeout=2, source="poll")
        line = next((s for s in position["lines"] if s.startswith("GetJPos OK ")), "")
        fields = line.removeprefix("GetJPos OK ").split()
        values = fields[:6]
        if len(values) != 6:
            raise ValueError("设备未返回完整六轴位置")
        joints = [finite(v, -10000, 10000) for v in values]
        text = " ".join(status["lines"])
        def tag(name, default=""):
            match = re.search(rf"\b{name}:([^\s]+)", text)
            return match[1] if match else default
        flags = re.search(r"\bENABLED:([01]) HOMED:([01]) ACTIVE:([01]) QUEUE:(\d+)\b", text)
        if not flags or not tag("STATE"):
            raise ValueError("设备状态字段不完整")
        hand = re.search(r"HD\[7\] (\w+).*?angle=([\-\d.]+)", text)
        calibration = tag("HAND_CAL") == "1"
        closed, opened = float(tag("CLOSED", "0")), float(tag("OPENED", "0"))
        raw = float(hand[2]) if hand else None
        hand_online = bool(hand and hand[1] == "OL")
        hand_pair = tag("HAND_PAIR")
        if hand_pair and hand_pair != "2":
            raise ValueError("主控未支持开度关度互补协议，请更新 REF 固件")
        feedback = fields[6] if len(fields) >= 7 else ""
        reason = tag("HAND_REASON", "none")
        if feedback == "HAND_VALID:0":
            extra = " ".join(fields[7:])
            if extra and not re.fullmatch(r"HAND_REASON:[a-z_]+(?: J7_RAW:-?\d+(?:\.\d+)?)?", extra):
                raise ValueError("手爪诊断字段错误")
            reason = fields[7].split(":")[1] if extra else "invalid"
        elif len(fields) not in (6, 7):
            raise ValueError("手爪反馈字段错误")
        percent = None
        if feedback == "H:2":
            if raw is not None and hand_online and calibration and abs(opened - closed) > 1:
                percent = max(0.0, min(100.0, (raw - closed) / (opened - closed) * 100))
        elif feedback not in {"", "HAND_VALID:0"}:
            _, measured = hand_feedback(feedback)
            if hand_online and calibration:
                percent = measured
        reference = tag("HAND_REF")
        rgb_enabled, rgb_mode = tag("RGB_ENABLED"), tag("RGB_MODE")
        if reference == "0" or reason != "none" or "GRIP HAND_VALID:0" in text:
            percent = None
        with self.lock:
            if reference in ("0", "1"):
                self.reference = reference == "1" and percent is not None and hand_online
            elif not hand_online or reason != "none":
                self.reference = False
            self.current["hand_feedback_reason"] = reason
            self.current.update(connected=True, joints_deg=joints, enabled=flags[1] == "1", homed=flags[2] == "1", active=flags[3] == "1", queue=int(flags[4]), teaching=tag("STATE") == "TEACHING", state=tag("STATE"), fault=tag("FAULT", "unknown"), firmware=tag("FW"), hand_percent=percent, hand_raw_deg=raw, hand_online=bool(hand and hand[1] == "OL"), hand_calibrated=calibration, hand_closed_deg=closed, hand_opened_deg=opened)
            self.current.update(parse_diagnostics(status["lines"]))
            self.current["teach_mode"] = tag("TEACH_MODE", "DRAG" if self.current["teaching"] else "OFF")
            self.current["teach_point_supported"] = bool(tag("TEACH_MODE"))
            self.current["group8"] = tag("GROUP8") == "1"
            self.current["rgb_enabled"] = {"0": False, "1": True}.get(rgb_enabled)
            self.current["rgb_mode"] = int(rgb_mode) if re.fullmatch(r"[0-9]|1[01]", rgb_mode) else None
            self.current.pop("last_error", None)
            self.last_update = time.monotonic()
            # 与完整快照原子发布；同一系统时钟刻度内的独立回读也有不同序号。
            self.current.update(sample_seq=self.current.get("sample_seq", 0) + 1,
                                sample_ms=round(time.perf_counter() * 1000))
        return self.snapshot()

    def _poll(self):
        while not self.stop_event.wait(0.4):
            link = self.link
            if not link:
                continue
            try:
                self.refresh()
            except Exception as exc:
                self._handle_poll_error(link, exc)

    def _handle_poll_error(self, link, error):
        """记录轮询错误；只有传输层已判定断线时才释放串口句柄。"""
        message = str(getattr(link, "error", None) or error)
        transport_failed = bool(getattr(link, "error", None)) or getattr(link, "running", True) is False
        if not transport_failed:
            with self.lock:
                if self.link is link:
                    self.current["last_error"] = message
            return False

        with self.operation_lock:
            with self.refresh_lock:
                with self.lock:
                    if self.link is not link:
                        return True
                    self.current["last_error"] = message
                    self.last_update = 0
                    self.reference = False
                    self.link = None
                try:
                    link.close()
                except Exception:
                    pass
        return True

    def execute_group(self, row):
        return self.command(group_command(row))

    def command(self, command):
        command = validate_command(command)
        name = command.split()[0]
        exclusive = name not in QUERIES | {"!STOP", "!PAUSE", "!RESUME"}
        if exclusive and not self.operation_lock.acquire(blocking=False):
            raise ValueError("已有设备操作正在执行，请等待完成")
        try:
            if name in {"!RESUME", "#REBOOT", "#OFFSET_J"}:
                # 恢复应答不能插入状态行，重启确认后也不能再向旧会话发起轮询。
                # 暂停和急停仍可立即下发，不等待轮询锁。
                with self.refresh_lock:
                    return self._command(command)
            return self._command(command)
        finally:
            if exclusive:
                self.operation_lock.release()

    def _command(self, command):
        if not self.link:
            raise ConnectionError("请先连接机械臂")
        name, *args = command.split()
        if self.reconnect_required and name != "!STOP":
            raise ConnectionError("主控重启已应答，请断开并重新连接后核验")
        if name == "#TEACH_POINT":
            result = self.link.request(command, timeout=2)
            return {**result, "point": parse_point(result["lines"])}
        if name in {"!TEACH_ON", "!TEACH_EDIT", "!TEACH_DRAG"}:
            before = self.refresh()
            if not before["teaching"]:
                check_start(before)
            elif name != "!TEACH_EDIT" and before["teach_mode"] == "EDIT":
                require_home(before["joints_deg"])
            if name != "!TEACH_ON" and not before["teach_point_supported"]:
                raise ValueError("当前主控未支持示教子模式")
        if name == "!RESUME" and self.review_required:
            state = self.refresh()
            if state["active"] or state["queue"] or state["teaching"]:
                raise ValueError("急停保留了动作或示教状态，不能自动恢复；请在现场处理残留任务后重新连接")
            result = self.link.request(command, timeout=8)
            # 先清除急停前的缓存，再以本次设备回读为准。
            self.reference = False
            state = self.refresh()
            if state["state"] != "NORMAL" or state["fault"] != "none" or state["active"] or state["queue"]:
                raise ValueError("恢复指令已返回，但设备状态尚未通过核验")
            self.review_required = False
            return {**result, "message": "设备已恢复正常，请重新核对姿态"}
        if self.review_required and name not in QUERIES | {"!STOP", "!CLOSE"}:
            raise ValueError("上次运动结果待核对，请先核对设备状态并重新连接")
        preflight_state = None
        if name.startswith("!HD_"):
            preflight_state = self.refresh()
            check_hand_ready(preflight_state)
        if name == "!HD_POS" and not self.reference:
            raise ValueError("J7 开度参考未就绪，启动时会自动建立，请核对设备反馈")
        motion = command.startswith(("&", "@"))
        motion_fields = command[1:].split(",") if motion else []
        group = command.startswith("&")
        if motion:
            check_group_ready(self.refresh(), require_hand=group and len(motion_fields) == 8)
        if name in {"#SETLIMIT", "#SETPID", "#OFFSET_J"}:
            targets_hand = ((name == "#OFFSET_J" and args == ["7"])
                            or (name in {"#SETLIMIT", "#SETPID"} and args[:1] == ["7"])
                            )
            if targets_hand:
                preflight_state = preflight_state or self.refresh()
                check_hand_ready(preflight_state)
        if name in MAINTENANCE:
            check_maintenance_ready(preflight_state or self.refresh())
        operation = self._begin_operation(command) if name not in QUERIES else None
        succeeded = False
        verified = True
        failure = None
        try:
            result = self.link.request(command, timeout=90 if motion or name in LONG_COMMANDS else 8)
            if name in {"#GETPID", "#GETLIMIT"}:
                check_parameter_reply(command, result["lines"])
            if name == "!HD_O":
                self.reference = True
            if name in {"!HD_ZERO", "#REBOOT", "#OFFSET_J", "!CALIBRATION"}:
                self.reference = False
            if name == "!CALIBRATION":
                state = self.refresh()
                line = next((item for item in result["lines"] if item.startswith("Calibration OK ARM:1 HAND:")), "")
                if not line or state["enabled"]:
                    raise ValueError("联合标定回执或最终失能状态未通过核验")
                result = {**result, "calibration": line}
            if name == "#REBOOT" or (name == "#OFFSET_J" and args == ["all"]):
                # 固件先确认请求，再延时重启。此时的在线快照仍可能来自重启前。
                if name == "#REBOOT" and result["lines"] != ["Reboot OK"]:
                    raise ValueError("重启应答不符合预期，请核对设备状态")
                reconnect = name == "#OFFSET_J" or not args or int(args[0]) == 0
                if reconnect:
                    with self.lock:
                        self.reconnect_required = self.review_required = True
                        self.last_update = 0
                verified = False
                message = ("主控重启请求已应答，正在自动刷新端口并重连" if reconnect
                           else f"节点 J{int(args[0])} 重启请求已应答，请等待并查询节点状态")
                return {**result, "message": message, "requires_reconnect": reconnect,
                        "auto_reconnect": reconnect, "verified": False}
            if name == "!STOP":
                self.review_required = True
            state = self.refresh()
            if name in RGB_COMMANDS:
                result = {**result, **check_rgb_reply(command, state)}
            if motion:
                check_group_ready(state, require_hand=group and len(motion_fields) == 8)
                if len(motion_fields) == 8 and group:
                    result = {**result, **group_result(command, result["lines"], state)}
                else:
                    result = {**result, **motion_result(command, result["lines"], state)}
                if result.get("hand_action_code") == 1 and result.get("hand_amount") is None:
                    self.reference = True
            if name == "!CLOSE" and (state["enabled"] or state["active"] or state["queue"] or state["fault"] != "none" or max(abs(a - b) for a, b in zip(state["joints_deg"], (0, -75, 180, 0, 0, 0))) > 0.5):
                self.review_required = True
                raise ValueError("休息指令已应答，但 REST、失能或故障状态未通过回读核验")
            succeeded = True
            return {"message": "设备已确认指令完成", **result}
        except (TimeoutError, ConnectionError, ValueError) as error:
            failure = str(error)
            if operation is not None and failure_requires_review(error):
                self.review_required = True
            raise
        finally:
            if operation is not None:
                self._finish_operation(operation, succeeded, failure, verified=verified)

    def set_teach(self, enabled, mode=None):
        target = target_mode(enabled, mode)
        self.command("!TEACH_" + (mode or ("ON" if enabled else "OFF")))
        state = self.snapshot()
        if (state["teaching"] != enabled or state["teach_mode"] != target or
                state["enabled"] != (target != "DRAG") or state["state"] != ("TEACHING" if enabled else "NORMAL")):
            raise ValueError("示教状态与请求不一致，请核对设备")

    def jog(self, point):
        point.validate()
        state = self.refresh()
        arm_nodes = [node for node in state.get("nodes", []) if node["id"] <= 6]
        if (self.review_required or state["teaching"] or not state["enabled"] or
                state["fault"] != "none" or state["state"] != "NORMAL" or
                [node["id"] for node in arm_nodes] != list(range(1, 7)) or
                any(not node["online"] for node in arm_nodes)):
            raise ValueError("设备未就绪，不能执行滑动条运动")
        if point.hand_action != "none":
            check_hand_ready(state)
            if point.hand_action == "percent" and not self.reference:
                raise ValueError("J7 开度参考未就绪")
        joints = [finite(value, *bounds) for value, bounds in zip(point.joints_deg, JOINT_LIMITS)]
        speed = finite(point.speed, 0.01, 100)
        values = [*(f"{value:.2f}" for value in joints)]
        if point.hand_action == "percent":
            values.append(f"1:{round(point.hand_percent)}")
        elif point.hand_action == "open":
            values.append("1")
        elif point.hand_action == "close":
            values.append("0")
        values.append(f"{speed:.2f}")
        command = "&" + ",".join(values)
        with self.jog_lock:
            if self.jog_item is not None:
                self.link.cancel(self.jog_item, "replaced")
            self.jog_item = self.link.begin(command, source="jog")
            item = self.jog_item
            threading.Thread(target=self._collect_jog, args=(item,), daemon=True).start()
        return {"accepted": True, "message": "滑动条运动命令已发送，可继续调整", "command": command}

    def _collect_jog(self, item):
        try:
            self.link.finish(item, timeout=90, allow_replaced=True)
        except (ConnectionError, TimeoutError, ValueError) as error:
            if str(error) != "replaced":
                self.review_required = True
        finally:
            with self.jog_lock:
                if self.jog_item is item:
                    self.jog_item = None

    def execute(self, point, speed_scale, control):
        if not self.operation_lock.acquire(blocking=False):
            raise ValueError("已有设备操作正在执行")
        try:
            state = self.refresh()
            arm_nodes = [node for node in state.get("nodes", []) if node["id"] <= 6]
            if (self.review_required or state["teaching"] or not state["enabled"]
                    or state["fault"] != "none" or state["state"] != "NORMAL"
                    or state["active"] or state["queue"]
                    or [node["id"] for node in arm_nodes] != list(range(1, 7))
                    or any(not node["online"] for node in arm_nodes)):
                raise ValueError("设备未就绪，请检查使能、示教、队列和故障状态")
            if point.hand_action != "none":
                check_hand_ready(state)
            if point.hand_action == "percent" and not self.reference:
                raise ValueError("J7 开度参考未就绪，启动时会自动建立，请核对设备反馈")
            speed = finite(point.speed * speed_scale, 0.01, 100)
            joints = [finite(v, *bounds) for v, bounds in zip(point.joints_deg, JOINT_LIMITS)]
            if len(joints) != 6:
                raise ValueError("必须提供完整六轴点位")
            command = "&" + ",".join(f"{v:.2f}" for v in (*joints, speed))
            self._motion(command, control)
            if point.hand_action != "none":
                # 保留各点原始目标，以最新反馈决定是否需要动作，不能只比较相邻目标。
                state = self.refresh()
                target = 100 if point.hand_action == "open" else 0 if point.hand_action == "close" else round(point.hand_percent)
                current = state["hand_percent"]
                if point.hand_action == "percent" and (current is None or not math.isfinite(current)):
                    raise ValueError("手爪开度反馈无效，不能判断是否需要动作，请核对设备状态")
                unchanged = current is not None and math.isfinite(current) and round(current) == target
                hand_command = {"open": "!HD_O", "close": "!HD_C", "percent": f"!HD_POS {round(point.hand_percent)}"}[point.hand_action]
                # 本次连接尚无参考时，显式张开仍须由固件确认，不能凭反馈伪造参考。
                if not unchanged or (point.hand_action == "open" and not self.reference):
                    self._motion(hand_command, control)
                    if point.hand_action == "open":
                        self.reference = True
            actual = self.refresh()
            if max(abs(a - b) for a, b in zip(joints, actual["joints_deg"])) > 0.5:
                raise ValueError("运动返回完成，但六轴回读误差超过 0.5°")
            if point.hand_action != "none":
                target = 100 if point.hand_action == "open" else 0 if point.hand_action == "close" else round(point.hand_percent)
                if actual["hand_percent"] is None or not math.isfinite(actual["hand_percent"]) or abs(actual["hand_percent"] - target) > 2:
                    raise ValueError("手爪回读未达到目标开度，请检查标定和运动状态")
        except (TimeoutError, ConnectionError):
            self.review_required = True
            raise
        finally:
            self.operation_lock.release()

    def _motion(self, command, control):
        control.check()
        link = self.link
        if link is None:
            raise ConnectionError("串口未连接，不能发送运动命令")
        item = link.begin(command)
        operation = self._begin_operation(command, item["id"])
        succeeded = False
        failure = None
        deadline = time.monotonic() + 90
        paused = False
        try:
            while True:
                if control.terminal:
                    # !STOP 保留急停队列，不能伪装成队列已清空的取消。
                    self.review_required = True
                    link.request("!STOP", timeout=5)
                    control.check()
                if item["done"].is_set():
                    link.finish(item, timeout=0)
                    control.check()
                    succeeded = True
                    return
                if control.paused != paused:
                    link.request("!PAUSE" if control.paused else "!RESUME", timeout=5)
                    paused = control.paused
                if paused:
                    deadline = time.monotonic() + 90
                if time.monotonic() > deadline:
                    self.review_required = True
                    link.request("!STOP", timeout=5)
                    raise TimeoutError("运动等待超时，已请求急停，设备结果待核对；未自动重发")
                item["done"].wait(0.02)
        except Exception as error:
            failure = str(error)
            raise
        finally:
            link.discard(item)
            self._finish_operation(operation, succeeded, failure)

    def operation(self, operation, payload):
        if operation == "teach_prepare":
            return check_start(self.refresh())
        if operation == "teach_point":
            return self.command("#TEACH_POINT")["point"]
        if operation == "ports":
            return self.ports()
        if operation == "connect":
            return self.connect(payload.get("port"), payload.get("baudrate", 115200))
        if operation == "disconnect":
            return self.disconnect()
        if operation == "command":
            if str(payload.get("command", "")).strip().upper() in {"!TEACH_ON", "!TEACH_DRAG"}:
                raise ValueError("请通过示教模式接口确认已扶稳机械臂")
            return self.command(payload.get("command"))
        if operation == "logs":
            return self.link.logs(payload.get("after", 0)) if self.link else {"entries": [], "cursor": 0}
        raise ValueError("不支持的设备操作")

    def close(self):
        self.stop_event.set()
        self.worker.join(timeout=5)
        if self.link:
            self.link.close()
            self.link = None
