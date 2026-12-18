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
from .groups import JOINT_LIMITS, check_group_ready, group_command, group_result, hand_feedback


LONG_COMMANDS = {"!START", "!HOME", "!RESET", "!CLOSE", "!HD_O", "!HD_C", "!HD_POS", "!TEACH_OFF", "!CALIBRATION"}
NO_ARGS = {"!START", "!HOME", "!RESET", "!CLOSE", "!STOP", "!PAUSE", "!RESUME", "!TEACH_ON", "!TEACH_OFF", "!HD_O", "!HD_C", "!HD_EN", "!HD_DIS", "!RGB_ON", "!RGB_OFF", "!HD_ZERO", "!CALIBRATION"}
NO_ARGS.update({"!TEACH_DRAG", "!TEACH_EDIT"})
QUERIES = {"#STATUS", "#TEACH_POINT", "#GETJPOS", "#GETLPOS", "#GETSPEED", "#GETCMDMODE", "#ONLINE", "#GETLIMIT", "#GETPID"}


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
                      "stalled": bool(re.search(r"\bstalled=1\b", detail))})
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


def validate_command(command):
    if not isinstance(command, str) or not command.strip() or any(c in command for c in "\r\n\x00"):
        raise ValueError("每次只能发送一条非空命令")
    command = command.strip()
    if command.startswith("&"):
        return group_command(command)
    tokens = command.split()
    name, arguments = tokens[0], tokens[1:]
    if name in NO_ARGS:
        if arguments:
            raise ValueError("此命令不接受参数")
    elif name in QUERIES:
        if name in {"#ONLINE", "#GETLIMIT", "#GETPID"}:
            if arguments and arguments[0] != "all" and not finite(arguments[0], 1, 7).is_integer():
                raise ValueError("节点编号必须为整数")
            parameters = {"ACC", "SPEED", "CURRENT"} if name == "#GETLIMIT" else {"KP", "KI", "KD", "KV"} if name == "#GETPID" else set()
            if len(arguments) > 2 or (len(arguments) == 2 and (arguments[0] == "all" or arguments[1] not in parameters)):
                raise ValueError("查询参数无效")
        elif arguments:
            raise ValueError("此查询不接受参数")
    elif name in {"!HD_POS", "!HD_I", "!RGB_MODE", "#CMDMODE"}:
        if len(arguments) != 1:
            raise ValueError("此命令需要一个参数")
        low, high = {"!HD_POS": (0, 100), "!HD_I": (0.01, 2), "!RGB_MODE": (0, 11), "#CMDMODE": (1, 4)}[name]
        value = finite(arguments[0], low, high)
        if name != "!HD_I" and not value.is_integer():
            raise ValueError("此参数必须为整数")
    elif name == "!RGB_CUSTOM":
        if len(arguments) != 3 or any(not finite(v, 0, 255).is_integer() for v in arguments):
            raise ValueError("RGB 需要三个 0～255 的整数")
    elif name in {"#SETLIMIT", "#SETPID"}:
        if len(arguments) < 3 or not finite(arguments[0], 1, 7).is_integer():
            raise ValueError("请指定节点 1～7 及参数")
        definitions = {"ACC": (1 / 51200, 1000), "SPEED": (0, 30), "CURRENT": (0.001, 3.3)} if name == "#SETLIMIT" else {key: (0, 2147483647) for key in ("KP", "KI", "KD", "KV")}
        if arguments[1] in definitions:
            if len(arguments) != 3:
                raise ValueError("单参数写入需要一个值")
            value = finite(arguments[2], *definitions[arguments[1]])
            if name == "#SETPID" and not value.is_integer():
                raise ValueError("PID 参数必须为非负整数")
        else:
            if len(arguments) != len(definitions) + 1:
                raise ValueError("整组参数数量不正确")
            for value, bounds in zip(arguments[1:], definitions.values()):
                number = finite(value, *bounds)
                if name == "#SETPID" and not number.is_integer():
                    raise ValueError("PID 参数必须为非负整数")
    elif name in {"#OFFSET_J", "#REBOOT"}:
        valid_all = (name == "#REBOOT" and not arguments) or (name == "#OFFSET_J" and arguments == ["all"])
        if not valid_all and (len(arguments) != 1 or not finite(arguments[0], 0 if name == "#REBOOT" else 1, 7).is_integer()):
            raise ValueError("节点编号不正确")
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
        self.refresh_lock = threading.RLock()
        self.stop_event = threading.Event()
        self.reference = False
        self.review_required = False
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
            return {**self.current, "connected": bool(self.link and not self.link.error and age is not None and age < 3), "port_open": bool(self.link), "status_age_ms": int(age * 1000) if age is not None else None, "hand_reference": self.reference, "requires_review": self.review_required, "operation": operation, "log_session_id": getattr(self.link, "session_id", None)}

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

    def _finish_operation(self, identifier, succeeded, error=None):
        with self.lock:
            operation = self.pending_operations.pop(identifier)
            operation.update(state="succeeded" if succeeded else "failed", error=error,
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
            self.review_required = False
            try:
                self.refresh()
            except Exception:
                self.link.close()
                self.link = None
                raise
            with self.lock:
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
        flags = re.search(r"ENABLED:(\d) HOMED:(\d) ACTIVE:(\d) QUEUE:(\d+)", text)
        if not flags or not tag("STATE"):
            raise ValueError("设备状态字段不完整")
        hand = re.search(r"HD\[7\] (\w+).*?angle=([\-\d.]+)", text)
        calibration = tag("HAND_CAL") == "1"
        closed, opened = float(tag("CLOSED", "0")), float(tag("OPENED", "0"))
        raw = float(hand[2]) if hand else None
        hand_online = bool(hand and hand[1] == "OL")
        if tag("HAND_PAIR") != "2":
            raise ValueError("主控未支持开度关度互补协议，请更新 REF 固件")
        feedback = fields[6] if len(fields) >= 7 else ""
        reason = tag("HAND_REASON", "none")
        if feedback == "HAND_VALID:0":
            extra = " ".join(fields[7:])
            if extra and not re.fullmatch(r"HAND_REASON:[a-z_]+(?: J7_RAW:-?\d+(?:\.\d+)?)?", extra):
                raise ValueError("手爪诊断字段错误")
            reason = fields[7].split(":")[1] if extra else "invalid"
        elif len(fields) != 7:
            raise ValueError("手爪反馈字段错误")
        percent = None
        if feedback == "H:2":
            if raw is not None and hand_online and calibration and abs(opened - closed) > 1:
                percent = max(0.0, min(100.0, (raw - closed) / (opened - closed) * 100))
        elif feedback != "HAND_VALID:0":
            _, measured = hand_feedback(feedback)
            if hand_online and calibration:
                percent = measured
        reference = tag("HAND_REF")
        if reference == "0" or reason != "none" or "GRIP HAND_VALID:0" in text:
            percent = None
        with self.lock:
            if reference in ("0", "1"):
                self.reference = reference == "1" and percent is not None
            self.current["hand_feedback_reason"] = reason
            self.current.update(connected=True, joints_deg=joints, enabled=flags[1] == "1", homed=flags[2] == "1", active=flags[3] == "1", queue=int(flags[4]), teaching=tag("STATE") == "TEACHING", state=tag("STATE"), fault=tag("FAULT", "unknown"), firmware=tag("FW"), hand_percent=percent, hand_raw_deg=raw, hand_online=bool(hand and hand[1] == "OL"), hand_calibrated=calibration, hand_closed_deg=closed, hand_opened_deg=opened)
            self.current.update(parse_diagnostics(status["lines"]))
            self.current["teach_mode"] = tag("TEACH_MODE", "DRAG" if self.current["teaching"] else "OFF")
            self.current["teach_point_supported"] = bool(tag("TEACH_MODE"))
            self.current["group8"] = tag("GROUP8") == "1"
            self.current.pop("last_error", None)
            self.last_update = time.monotonic()
            # 与完整快照原子发布；同一系统时钟刻度内的独立回读也有不同序号。
            self.current.update(sample_seq=self.current.get("sample_seq", 0) + 1,
                                sample_ms=round(time.perf_counter() * 1000))
        return self.snapshot()

    def _poll(self):
        while not self.stop_event.wait(0.4):
            if not self.link:
                continue
            try:
                self.refresh()
            except Exception as exc:
                with self.lock:
                    self.current["last_error"] = str(exc)

    def execute_group(self, row):
        return self.command(group_command(row))

    def command(self, command):
        command = validate_command(command)
        name = command.split()[0]
        exclusive = name not in QUERIES | {"!STOP", "!PAUSE", "!RESUME"}
        if exclusive and not self.operation_lock.acquire(blocking=False):
            raise ValueError("已有设备操作正在执行，请等待完成")
        try:
            if name == "!RESUME":
                # 恢复等待当前状态查询结束，避免固件把恢复应答插入状态行。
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
        name = command.split()[0]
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
        if name == "!HD_POS" and not self.reference:
            raise ValueError("J7 开度参考未就绪，启动时会自动建立，请核对设备反馈")
        group = command.startswith("&")
        if group:
            check_group_ready(self.refresh())
        operation = self._begin_operation(command) if name not in QUERIES else None
        succeeded = False
        failure = None
        try:
            result = self.link.request(command, timeout=90 if group or name in LONG_COMMANDS else 8)
            if name == "!HD_O":
                self.reference = True
            if name in {"!HD_ZERO", "#REBOOT", "#OFFSET_J", "!CALIBRATION"}:
                self.reference = False
            if name == "!STOP":
                self.review_required = True
            state = self.refresh()
            if group:
                check_group_ready(state)
                result = {**result, **group_result(command, result["lines"], state)}
                if result["hand_action_code"] == 1 and result["hand_amount"] is None:
                    self.reference = True
            if name == "!CLOSE" and (state["enabled"] or state["active"] or state["queue"] or state["fault"] != "none" or max(abs(a - b) for a, b in zip(state["joints_deg"], (0, -75, 180, 0, 0, 0))) > 0.5):
                self.review_required = True
                raise ValueError("休息指令已应答，但 REST、失能或故障状态未通过回读核验")
            succeeded = True
            return {**result, "message": "设备已确认指令完成"}
        except (TimeoutError, ConnectionError, ValueError) as error:
            failure = str(error)
            if operation is not None:
                self.review_required = True
            raise
        finally:
            if operation is not None:
                self._finish_operation(operation, succeeded, failure)

    def set_teach(self, enabled, mode=None):
        target = target_mode(enabled, mode)
        self.command("!TEACH_" + (mode or ("ON" if enabled else "OFF")))
        state = self.snapshot()
        if (state["teaching"] != enabled or state["teach_mode"] != target or
                state["enabled"] != (target != "DRAG") or state["state"] != ("TEACHING" if enabled else "NORMAL")):
            raise ValueError("示教状态与请求不一致，请核对设备")

    def execute(self, point, speed_scale, control):
        if not self.operation_lock.acquire(blocking=False):
            raise ValueError("已有设备操作正在执行")
        try:
            state = self.refresh()
            if self.review_required or state["teaching"] or not state["enabled"] or state["fault"] != "none" or state["state"] != "NORMAL" or state["active"] or state["queue"] or any(not node["online"] for node in state.get("nodes", [])):
                raise ValueError("设备未就绪，请检查使能、示教、队列和故障状态")
            if point.hand_action == "percent" and not self.reference:
                raise ValueError("J7 开度参考未就绪，启动时会自动建立，请核对设备反馈")
            speed = finite(point.speed * speed_scale, 0.01, 100)
            joints = [finite(v, *bounds) for v, bounds in zip(point.joints_deg, JOINT_LIMITS)]
            if len(joints) != 6:
                raise ValueError("必须提供完整六轴点位")
            command = "&" + ",".join(f"{v:.4f}" for v in (*joints, speed))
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
