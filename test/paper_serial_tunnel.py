"""实机补测用串口字节转接：单连接、保存双向原文、断线请求停止。"""

import argparse
import base64
from datetime import datetime
import ipaddress
import json
import os
from pathlib import Path
import select
import socket
import time


VERSION = "1.0.2"


class Journal:
    def __init__(self, folder):
        self.folder = Path(folder)
        self.folder.mkdir(parents=True, exist_ok=False)
        self.stream = (self.folder / "tunnel.jsonl").open("x", encoding="utf-8", buffering=1)
        self.sequence = 0

    def record(self, event, payload=None, **fields):
        self.sequence += 1
        row = {"seq": self.sequence, "at": datetime.now().astimezone().isoformat(),
               "monotonic_ns": time.monotonic_ns(), "event": event, **fields}
        if payload is not None:
            row.update(bytes=len(payload), data_b64=base64.b64encode(payload).decode("ascii"),
                       text=payload.decode("ascii", errors="replace"))
        self.stream.write(json.dumps(row, ensure_ascii=False) + "\n")
        return row

    def close(self):
        self.stream.close()


def write_all(descriptor, payload):
    remaining = memoryview(payload)
    while remaining:
        count = os.write(descriptor, remaining)
        if count <= 0:
            raise ConnectionError("伪终端写入中断")
        remaining = remaining[count:]


def forward_host(connection, device, journal, stop_path):
    connection.settimeout(2)
    pending = b""
    while not stop_path.exists():
        readable, _, _ = select.select([connection], [], [], 0.01)
        if readable:
            payload = connection.recv(4096)
            if not payload:
                if pending:
                    journal.record("incomplete_command_discarded", pending)
                return "远端连接关闭"
            journal.record("network_to_serial", payload)
            pending += payload
            while b"\n" in pending:
                line, _, pending = pending.partition(b"\n")
                command = line + b"\n"
                if len(command) > 1024:
                    raise ValueError("命令行超过转接长度限制")
                if device.write(command) != len(command):
                    raise IOError("串口未完整写入，不自动补发")
                journal.record("serial_write", command)
            if len(pending) > 1024:
                raise ValueError("未完成命令超过转接长度限制")
        waiting = device.in_waiting
        if waiting:
            payload = device.read(min(waiting, 4096))
            if payload:
                journal.record("serial_to_network", payload)
                connection.sendall(payload)
    return "收到停止标记"


def request_stop(device, journal):
    identifier = 1_500_000_000 + int(time.time()) % 1_000_000
    command = f"T:{identifier} !STOP\n".encode("ascii")
    journal.record("disconnect_stop_tx", command)
    if device.write(command) != len(command):
        raise IOError("停止请求未完整写入")
    deadline = time.monotonic() + 2
    received = b""
    confirmed = False
    while time.monotonic() < deadline:
        payload = device.read(device.in_waiting or 1)
        if payload:
            journal.record("disconnect_stop_rx", payload)
            received += payload
            for line in received.splitlines():
                if line.startswith(f"R:{identifier} ".encode("ascii")) and b"Stop OK" in line:
                    confirmed = True
                    break
        if confirmed:
            break
    journal.record("disconnect_stop_result", request=identifier, acknowledged=confirmed)
    return confirmed


def host(args, journal):
    import serial

    if not ipaddress.ip_address(args.bind).is_private:
        raise ValueError("仅允许绑定内网或回环地址")
    expected_peer = str(ipaddress.ip_address(args.peer))
    stop_path = journal.folder / "停止请求.flag"
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as server:
        server.bind((args.bind, args.tcp_port))
        server.listen(1)
        server.settimeout(0.5)
        journal.record("host_ready", version=VERSION, bind=args.bind, tcp_port=args.tcp_port,
                       peer=expected_peer, serial=args.serial, baudrate=115200)
        print("转接监听已启动，尚未打开串口", flush=True)
        while not stop_path.exists():
            try:
                connection, address = server.accept()
            except socket.timeout:
                continue
            if address[0] != expected_peer:
                journal.record("peer_rejected", peer=address[0])
                connection.close()
                continue
            journal.record("peer_accepted", peer=address[0])
            with connection:
                connection.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
                with serial.Serial(args.serial, 115200, timeout=0.05, write_timeout=1) as device:
                    journal.record("serial_opened", serial=args.serial)
                    try:
                        reason = forward_host(connection, device, journal, stop_path)
                        journal.record("forwarding_ended", reason=reason)
                    finally:
                        request_stop(device, journal)
            return


def guest(args, journal):
    import sys

    if sys.platform == "win32":
        raise RuntimeError("伪终端转接端必须在 Linux 环境运行")
    import tty

    stop_path = journal.folder / "停止请求.flag"
    with socket.create_connection((args.host, args.tcp_port), timeout=5) as connection:
        connection.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
        connection.settimeout(2)
        master, slave = os.openpty()
        try:
            tty.setraw(slave)
            endpoint = {"version": VERSION, "pty": os.ttyname(slave), "host": args.host,
                        "tcp_port": args.tcp_port, "pid": os.getpid()}
            (journal.folder / "endpoint.json").write_text(
                json.dumps(endpoint, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            journal.record("guest_ready", **endpoint)
            print(json.dumps(endpoint, ensure_ascii=False), flush=True)
            while not stop_path.exists():
                readable, _, _ = select.select([connection, master], [], [], 0.05)
                if connection in readable:
                    payload = connection.recv(4096)
                    if not payload:
                        raise ConnectionError("主机转接连接关闭，不自动重连")
                    journal.record("network_to_pty", payload)
                    write_all(master, payload)
                if master in readable:
                    payload = os.read(master, 4096)
                    if not payload:
                        raise ConnectionError("伪终端关闭")
                    journal.record("pty_to_network", payload)
                    connection.sendall(payload)
            journal.record("guest_stop_requested")
        finally:
            os.close(master)
            os.close(slave)


def main():
    parser = argparse.ArgumentParser(description="实机补测串口字节转接")
    parser.add_argument("role", choices=("host", "guest"))
    parser.add_argument("--folder", required=True, type=Path)
    parser.add_argument("--tcp-port", type=int, default=18763)
    parser.add_argument("--bind", default="192.168.2.1")
    parser.add_argument("--peer", default="192.168.2.5")
    parser.add_argument("--host", default="192.168.2.1")
    parser.add_argument("--serial", default="COM3")
    args = parser.parse_args()
    journal = Journal(args.folder)
    try:
        (host if args.role == "host" else guest)(args, journal)
        journal.record("session_closed")
    except BaseException as error:
        journal.record("session_error", error=str(error), exception=type(error).__name__)
        raise
    finally:
        journal.close()


if __name__ == "__main__":
    main()
