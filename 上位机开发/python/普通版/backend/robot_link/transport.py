"""按事务号匹配应答，保留原始日志；超时不会自动重发。"""

from collections import OrderedDict, deque
from datetime import datetime
import json
import os
from pathlib import Path
import re
import threading
import time
from uuid import uuid4
from collections.abc import Callable

import serial

from .interfaces import SerialConnection


class SerialLink:
    def __init__(self, port, baudrate, folder, serial_factory: Callable[..., SerialConnection] | None = None):
        self.lock = threading.RLock()
        self.write_lock = threading.Lock()
        self.pending = {}
        self.transaction_sources = OrderedDict()
        self.session_id = uuid4().hex
        self.sequence = 0
        self.counter = int(time.time() * 1000) % 1_000_000_000
        self.entries = deque(maxlen=1200)
        self.running = True
        self.error = None
        self.port = port
        Path(folder).mkdir(parents=True, exist_ok=True)
        self.output = (Path(folder) / "serial.jsonl").open("a", encoding="utf-8", buffering=1)
        try:
            # Linux 上两版须协同使用独占锁；Windows 串口默认独占。测试替身无需支持串口锁。
            if serial_factory is None:
                self.connection = serial.Serial(port, baudrate, timeout=0.1, write_timeout=1,
                                                exclusive=True if os.name == "posix" else None)
            else:
                self.connection = serial_factory(port, baudrate, timeout=0.1, write_timeout=1)
        except serial.SerialException as exc:
            self.output.close()
            raise ConnectionError(f"无法打开串口 {port}，请检查设备、占用和权限：{exc}") from exc
        except Exception:
            self.output.close()
            raise
        self.reader = threading.Thread(target=self._receive, daemon=True, name="t3-serial-reader")
        self.reader.start()
        self.record("system", f"已连接 {port}，波特率 {baudrate}")

    def record(self, direction, text, *, source="device", transaction_id=None):
        with self.lock:
            self.sequence += 1
            entry = {"seq": self.sequence, "at": datetime.now().astimezone().isoformat(timespec="milliseconds"),
                     "direction": direction, "text": text, "session_id": self.session_id,
                     "source": source, "transaction_id": transaction_id}
            self.entries.append(entry)
            if not self.output.closed:
                self.output.write(json.dumps(entry, ensure_ascii=False) + "\n")

    @staticmethod
    def terminal(command, line):
        if re.search(r"\b(?:Error:|Replaced\b)", line):
            return True
        ending = {"#STATUS": "Status End", "#ONLINE": "Online End", "#GETLIMIT": "GetLimit End"}.get(command.split()[0])
        return line.startswith(ending) if ending else bool(re.search(r"\bOK\b", line))

    def _append_response(self, identifier, payload):
        """把一条设备回包交给对应事务；允许回包来自轮询中的 STR 标记。"""
        with self.lock:
            item = self.pending.get(identifier)
            if not item:
                return
            item["lines"].append(payload)
            if self.terminal(item["command"], payload):
                item["done"].set()

    def _dispatch_wire_line(self, line):
        """解析正常 R 回包及嵌入在其他回包中的 STR:<事务号> 回包。"""
        tokens = list(re.finditer(r"(?:^|(?<=\s))(R|STR):(\d+)\s+", line))
        if not tokens:
            self.record("rx", line, source="device", transaction_id=None)
            return

        first = tokens[0]
        first_kind = first[1]
        first_id = int(first[2])
        with self.lock:
            first_source = self.transaction_sources.get(first_id, "device") if first_kind == "R" else "device"
        self.record("rx", line, source=first_source, transaction_id=first_id if first_kind == "R" else None)

        for index, token in enumerate(tokens):
            kind = token[1]
            identifier = int(token[2])
            payload_start = token.end()
            payload_end = tokens[index + 1].start() if index + 1 < len(tokens) else len(line)
            payload = line[payload_start:payload_end].strip()
            if not payload:
                continue
            self._append_response(identifier, payload)
            if kind == "STR":
                with self.lock:
                    source = self.transaction_sources.get(identifier, "device")
                # 保留一条带原事务号的合成回包，使终端和导出日志能显示真正完成结果。
                self.record("rx", f"R:{identifier} {payload}", source=source, transaction_id=identifier)

    def begin(self, command, *, source="operation"):
        if not isinstance(command, str) or not command or len(command) > 240 or any(ord(c) < 32 or ord(c) > 126 for c in command):
            raise ValueError("命令必须是单行 ASCII 字符，长度不超过 240")
        with self.lock:
            if self.error or not self.running:
                raise ConnectionError(self.error or "串口已断开")
            self.counter += 1
            identifier = self.counter
            item = {"id": identifier, "command": command, "lines": [], "done": threading.Event(),
                    "started": time.monotonic(), "source": source}
            self.pending[identifier] = item
            # 已完成或超时的迟到应答仍沿用原事务来源，不能把后台轮询误显示为操作。
            self.transaction_sources[identifier] = source
            if len(self.transaction_sources) > 1200:
                self.transaction_sources.popitem(last=False)
        try:
            payload = f"T:{identifier} {command}"
            with self.write_lock:
                self.record("tx", payload, source=source, transaction_id=identifier)
                self.connection.write((payload + "\n").encode("ascii"))
            return item
        except Exception as exc:
            with self.lock:
                self.pending.pop(identifier, None)
            raise ConnectionError(f"串口发送失败：{exc}") from exc

    def finish(self, item, timeout: float = 8, *, allow_replaced=False):
        try:
            if not item["done"].wait(timeout):
                self.record("error", f"事务 {item['id']} 超时；结果待核对，未自动重发",
                            source=item["source"], transaction_id=item["id"])
                raise TimeoutError("设备应答超时，结果待核对；未自动重发")
            if item.get("error"):
                raise ConnectionError(item["error"])
            result = {key: item[key] for key in ("id", "command", "lines")}
            result["elapsed_ms"] = round((time.monotonic() - item["started"]) * 1000)
            if any(re.search(r"\b(?:Error:|Replaced\b)", line) for line in item["lines"]):
                raise ValueError("；".join(item["lines"]))
            return result
        finally:
            with self.lock:
                self.pending.pop(item["id"], None)

    def request(self, command, timeout: float = 8, *, source="operation", allow_replaced=False):
        return self.finish(self.begin(command, source=source), timeout, allow_replaced=allow_replaced)

    def cancel(self, item, reason="replaced"):
        with self.lock:
            if item["id"] in self.pending:
                item["error"] = reason
                item["done"].set()

    def discard(self, item):
        with self.lock:
            self.pending.pop(item["id"], None)

    def _receive(self):
        buffer = b""
        try:
            while self.running:
                buffer += self.connection.read(1)
                if len(buffer) > 16384:
                    raise ValueError("设备返回的单行数据超出长度限制")
                if b"\n" not in buffer:
                    continue
                raw, _, buffer = buffer.partition(b"\n")
                line = raw.decode("utf-8", errors="replace").rstrip("\r")
                self._dispatch_wire_line(line)
        except Exception as exc:
            # 主动关闭会唤醒正在阻塞的 read；此时仍需结束未决事务，但不是拔线故障。
            if self.running:
                self.error = f"串口连接中断：{exc}"
                self.record("error", self.error)
        finally:
            with self.lock:
                for item in self.pending.values():
                    # 主控重启可能紧接在应答之后断线，已收到完整回执的事务不能被覆盖。
                    if item["done"].is_set():
                        continue
                    item["error"] = self.error or "串口已关闭，运动结果待核对"
                    item["done"].set()

    def logs(self, after=0):
        with self.lock:
            rows = [dict(row) for row in self.entries if row["seq"] > after]
            return {"entries": rows, "cursor": self.sequence, "session_id": self.session_id}

    def close(self):
        self.running = False
        self.connection.close()
        self.reader.join(timeout=2)
        with self.lock:
            self.output.close()
