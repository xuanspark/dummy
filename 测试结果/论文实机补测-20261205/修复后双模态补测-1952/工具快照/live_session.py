"""实机串口会话：持续记录收发，按事务号等待，不清空接收缓冲区。

从标准输入逐行接收 JSON 操作；默认仅打开串口，不自动发送运动指令。
"""

import argparse
from datetime import datetime
import json
from pathlib import Path
import re
import threading
import time

import serial


class Session:
    def __init__(self, port, folder):
        folder.mkdir(parents=True, exist_ok=True)
        self.log = (folder / "串口原始日志.txt").open("a", encoding="utf-8", buffering=1)
        self.events = (folder / "transactions.jsonl").open("a", encoding="utf-8", buffering=1)
        self.lock = threading.RLock()
        self.items = {}
        self.counter = int(time.time()) % 100000000
        self.connection = serial.Serial(port, 115200, timeout=0.1, write_timeout=1)
        self.running = True
        self.reader_error = None
        self.reader = threading.Thread(target=self.receive, daemon=True)
        self.reader.start()
        self.record("会话", f"已连接 {port} @ 115200")

    def record(self, direction, text):
        stamp = datetime.now().astimezone().isoformat(timespec="milliseconds")
        with self.lock:
            line = f"{stamp} {direction} {text}"
            self.log.write(line + "\n")
            print(line, flush=True)

    def receive(self):
        buffer = b""
        try:
            while self.running:
                buffer += self.connection.read(self.connection.in_waiting or 1)
                while b"\n" in buffer:
                    raw, _, buffer = buffer.partition(b"\n")
                    line = raw.decode("utf-8", errors="replace").rstrip("\r")
                    self.record("RX", line)
                    match = re.match(r"R:(\d+) (.*)", line)
                    if match:
                        with self.lock:
                            item = self.items.get(int(match[1]))
                            if item is not None:
                                item["lines"].append(match[2])
                                item["received"].append(time.monotonic())
        except Exception as error:
            self.reader_error = str(error)
            self.record("接收异常", str(error))
        finally:
            if buffer:
                self.record("未结束接收片段", repr(buffer))

    def send(self, command):
        if self.reader_error:
            raise RuntimeError(self.reader_error)
        if not command or any(c in command for c in "\r\n"):
            raise ValueError("每次只能发送一条非空命令")
        self.counter += 1
        request = self.counter
        with self.lock:
            self.items[request] = {"command": command, "lines": [], "received": [], "started": time.monotonic()}
        payload = f"T:{request} {command}"
        self.record("TX", payload)
        self.connection.write((payload + "\n").encode("ascii"))
        return request

    def terminal(self, request):
        with self.lock:
            item = self.items[request]
            lines = list(item["lines"])
        command = item["command"]
        ending = {"#STATUS": "Status End", "#ONLINE": "Online End", "#GETLIMIT": "GetLimit End"}.get(command.split()[0])
        for line in lines:
            if " Error:" in line or " Replaced " in line:
                return line
            if ending and line.startswith(ending):
                return line
            if not ending and " OK" in line:
                return line
        return None

    def wait(self, request, timeout):
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            if self.reader_error:
                raise RuntimeError(self.reader_error)
            terminal = self.terminal(request)
            if terminal:
                with self.lock:
                    item = self.items[request]
                    completed = item["received"][item["lines"].index(terminal)]
                    result = {"request": request, "command": item["command"], "elapsed": round(completed - item["started"], 3), "terminal": terminal, "lines": list(item["lines"])}
                    self.events.write(json.dumps(result, ensure_ascii=False) + "\n")
                self.record("事务结束", json.dumps(result, ensure_ascii=False))
                return terminal
            time.sleep(0.02)
        self.record("等待超时", str(request))
        raise TimeoutError(f"事务 {request} 等待超时，未自动恢复或补发")

    def run(self, operation):
        if "hold" in operation:
            time.sleep(min(float(operation["hold"]), 30))
        if "wait" in operation:
            for request in operation["wait"]:
                self.wait(request, float(operation.get("timeout", 75)))
        if "send" in operation:
            requests = []
            for command in operation["send"]:
                request = self.send(command)
                requests.append(request)
                if operation.get("sequential", True):
                    result = self.wait(request, float(operation.get("timeout", 10)))
                    if " Error:" in result and not operation.get("allow_error", False):
                        self.record("操作停止", "收到错误，未继续发送本组剩余命令")
                        break
                else:
                    time.sleep(float(operation.get("gap", 0.2)))
            self.record("本组事务", json.dumps(requests))
        self.record("操作完成", "等待下一操作")

    def close(self):
        self.running = False
        self.reader.join(1)
        self.connection.close()
        self.record("会话", "串口已关闭")
        self.log.close()
        self.events.close()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", default="COM3")
    parser.add_argument("--folder", type=Path, required=True)
    args = parser.parse_args()
    session = Session(args.port, args.folder)
    try:
        while True:
            try:
                line = input()
            except EOFError:
                break
            if line.strip() == "exit":
                break
            try:
                session.run(json.loads(line))
            except Exception as error:
                session.record("操作异常", str(error))
    finally:
        session.close()


if __name__ == "__main__":
    main()
