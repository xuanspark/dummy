"""两版独占 USB 的静态验收。默认只查询，写操作只能由下列固定步骤生成。"""

import argparse
from datetime import datetime
import json
import math
from pathlib import Path
import re
import struct
import time

import httpx


AXES = range(1, 8)
FIELDS = {"LIMIT": ("ACC", "SPEED", "CURRENT"), "PID": ("KP", "KI", "KD", "KV")}
WRITES = {"#SETLIMIT", "#SETPID", "#CMDMODE", "!RGB_ON", "!RGB_OFF",
          "!RGB_MODE", "!RGB_CUSTOM", "!HD_I", "#REBOOT 0"}
QUERIES = {"#STATUS", "#GETJPOS", "#GETLPOS", "#GETSPEED", "#GETCMDMODE",
           "#TEACH_POINT", "#GETLIMIT", "#GETPID", "#ONLINE"}


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def parameters(kind, lines):
    data = {}
    node = None
    for line in lines:
        if kind == "LIMIT":
            item = re.fullmatch(r"LIMIT NODE:([1-7]) (ACC|SPEED|CURRENT):(\S+) APPLIED:(\S+)", line)
            if item:
                data[f"{item[1]}.{item[2]}"] = [item[3], item[4]]
        else:
            header = re.fullmatch(r"J([1-7])\s+OL:", line)
            if header:
                node = header[1]
            item = re.fullmatch(r"(KP|KI|KD|KV):(\d+)", line)
            if item:
                data[f"{node}.{item[1]}"] = [item[2]]
    return data


def stable_value(key, values):
    # REF 接收单精度浮点数，子板向零截断，不能把格式化后的六位小数直接当作可写原值。
    if len(values) == 1:
        require(0 <= int(values[0]) <= 2147483647, key)
        return values[0]
    scale = 1000 if key.endswith(".CURRENT") else 51200
    value = float(values[0])
    stored = round(value * scale)

    def single(number):
        return struct.unpack("f", struct.pack("f", number))[0]

    require(abs(value - stored / scale) < 0.000001, f"原值精度不明确：{key}")
    require(int(single(single(value) * scale)) == stored, f"写入会改变原始整数：{key}")
    if not key.endswith(".ACC"):
        require(values[0] == values[1], f"存在临时限制：{key}")
    return values[0]


class Audit:
    def __init__(self, args):
        self.args = args
        self.session = None
        self.folder = args.folder
        self.folder.mkdir(parents=True, exist_ok=False)
        self.http = httpx.Client(base_url=f"http://127.0.0.1:{args.port}/api/", timeout=18, trust_env=False)
        self.count = 0

    def record(self, name, data):
        with (self.folder / name).open("a", encoding="utf-8") as stream:
            stream.write(json.dumps({"at": datetime.now().astimezone().isoformat(), **data},
                                    ensure_ascii=False) + "\n")

    def state(self):
        state = self.http.get("status").raise_for_status().json()
        require(state.get("runtime") == self.args.runtime and state.get("simulation") is False
                and state.get("connected") and state.get("port_open") and state.get("firmware") == "1.11.4"
                and state.get("state") == "NORMAL" and state.get("fault") == "none"
                and state.get("enabled") is False and not state.get("hand_enabled")
                and state.get("active") is False and state.get("queue") == 0
                and state.get("teaching") is False and state.get("teach_mode") == "OFF"
                and not state.get("requires_review") and not state.get("active_task_id")
                and state["status_age_ms"] < 1500 and state.get("hand_calibrated") is True
                and state.get("log_session_id") and state["log_session_id"] == self.session,
                f"设备未通过静态验收条件：{state}")
        require([n["id"] for n in state["nodes"] if n["online"] and not n["stalled"]
                 and 0 <= n["age_ms"] <= 250] == list(AXES), "七轴状态或时效异常")
        return state

    def send(self, command):
        name = command.split()[0]
        writing = name not in QUERIES
        require("\n" not in command and "\r" not in command
                and (not writing or name in WRITES or command == "#REBOOT 0"), command)
        state = self.state()
        entry = {"session": self.session, "command": command, "sample": state["sample_seq"]}
        if writing:
            self.record("before-write.jsonl", {**entry, "state": state})
        response = self.http.post("device/command", json={"command": command, "confirmed": writing})
        result = response.json()
        self.record("transactions.jsonl", {**entry, "http": response.status_code, "result": result})
        self.count += 1
        if command == "#TEACH_POINT":
            require(response.status_code == 422 and "TeachPoint Error: state=NORMAL" in result["detail"], result)
            return []
        require(response.status_code == 200 and result.get("id") and result.get("lines"), (command, result))
        require(result["command"] == ("#ONLINE" if command == "#ONLINE all" else command), result)
        if command == "#REBOOT 0":
            require(result.get("requires_reconnect") and result.get("verified") is False, result)
        return result["lines"]

    def read(self, kind, target=""):
        lines = self.send(f"#GET{kind} {target}".strip())
        values = parameters(kind, lines)
        parts = target.split()
        nodes = AXES if target in ("", "all") else [int(parts[0])]
        expect = {f"{node}.{key}" for node in nodes for key in (parts[1:] or FIELDS[kind])}
        require(set(values) == expect, f"参数缺失：{expect ^ set(values)}")
        return values

    def online(self):
        lines = self.send("#ONLINE")
        require(lines[0] == "Online OK all_online" and lines[-1] == "Online End"
                and lines[1:-1] == [f"J[{n}] OL" for n in range(1, 7)] + ["HAND[7] OL"], lines)

    def status(self):
        lines = self.send("#STATUS")
        text = " ".join(lines)
        require(lines[-1] == "Status End" and "STATE:NORMAL" in text and "FAULT:none " in text
                and "ENABLED:0 HOMED:0 ACTIVE:0 QUEUE:0" in text and "HAND_CAL:1" in text
                and "CAN_DROP:0 " in text and "WARN:0 PASSIVE:0 OFFLINE:0" in text, text)
        return {k: v for k, v in re.findall(
            r"\b(CAN_RX|RGB_MODE|RGB_ENABLED|HAND_CAL|CLOSED|OPENED|FW):([\w.\-]+)", text)}

    def mode(self):
        line = self.send("#GETCMDMODE")[-1]
        result = re.fullmatch(r"GetCmdMode OK MODE:([1-4]) NAME:.+ RATIO:(\S+) STATE:NORMAL", line)
        require(result and float(result[2]) == (0.3 if result[1] == "3" else 1.0), line)
        return int(result[1])

    def baseline(self):
        status = self.status()
        self.online()
        mode = self.mode()
        speed = self.send("#GETSPEED")[-1]
        require(re.fullmatch(r"GetSpeed OK SPEED:[\d.]+", speed), speed)
        for command, prefix in [("#GETJPOS", "GetJPos"), ("#GETLPOS", "GetLPos")]:
            items = self.send(command)[-1].split()
            require(items[:2] == [prefix, "OK"] and len(items) >= 9
                    and all(math.isfinite(float(x)) for x in items[2:8])
                    and items[8].startswith(("H:", "HAND_VALID:0")), items)
        data = {kind: self.read(kind, "all") for kind in FIELDS}
        return dict(data, status=status, speed=speed, mode=mode)

    def queries(self, base):
        self.send("#TEACH_POINT")
        require(self.send("#ONLINE all")[0] == "Online OK all_online", "在线查询别名不匹配")
        for n in AXES:
            require(self.send(f"#ONLINE {n}") == [f"Online OK node={n} OL", "Online End"], n)
        for kind, fields in FIELDS.items():
            require(self.read(kind) == base[kind], kind)
            for n in AXES:
                for suffix in ("", *fields):
                    values = self.read(kind, f"{n} {suffix}".strip())
                    require(all(base[kind][k] == v for k, v in values.items()), values)
            print(kind, "queries:", self.count, flush=True)

    def write_parameters(self, base):
        safe = {k: stable_value(k, v) for kind in FIELDS for k, v in base[kind].items()}
        for kind, fields in FIELDS.items():
            for node in AXES:
                keys = [f"{node}.{field}" for field in fields]
                expected = {key: base[kind][key] for key in keys}
                require(self.read(kind, str(node)) == expected, expected)
                for field, key in [*zip(fields, keys), ("", "")]:
                    suffix = f"{field} {safe[key]}" if key else " ".join(safe[k] for k in keys)
                    result = self.send(f"#SET{kind} {node} {suffix}")
                    tag = "SetLimit" if kind == "LIMIT" else "SetPid"
                    require(result[-1] == f"{tag} OK node={node}" +
                            (" saved=1 verified=1" if kind == "LIMIT" else ""), result)
                    require(self.read(kind, str(node)) == expected, f"节点 {node} 写后复核不一致")
                print(kind, node, "verified", flush=True)

    def modes(self, base):
        for mode in (1, 2, 3, 4, base["mode"]):
            self.send(f"#CMDMODE {mode}")
            require(self.mode() == mode, mode)
            actual = self.read("LIMIT", "all")
            for node, cap in enumerate([15, 10, 10, 20, 20, 10], 1):
                key = f"{node}.ACC"
                target = min(float(base["LIMIT"][key][0]), cap * (6.5 if mode == 3 else 1))
                require(abs(float(actual[key][1]) - target) < 0.00004, actual[key])
        require(float(base["LIMIT"]["7.CURRENT"][0]) >= 0.7, "手爪限流低于预期")
        require(self.send("!HD_I 0.7") == ["HD_I OK current=0.700"], "动作电流响应异常")

    def lights(self, base):
        original = base["status"]
        require(original["RGB_MODE"] != "8", "自定义色无法从控制器备份")
        for switch in ("OFF", "ON"):
            self.send("!RGB_" + switch)
            require(self.status()["RGB_ENABLED"] == str(int(switch == "ON")), switch)
        for mode in range(12):
            if mode == 8:
                self.send("!RGB_CUSTOM 30 80 120")
                time.sleep(3)
                require(self.status()["RGB_MODE"] == "8", "自定义模式回读不符")
            self.send(f"!RGB_MODE {mode}")
            time.sleep(8 if mode >= 9 else 3)
            require(self.status()["RGB_MODE"] == str(mode), mode)
            self.online()
            print("RGB", mode, flush=True)
        if original["RGB_MODE"] != "11":
            self.send("!RGB_MODE " + original["RGB_MODE"])
            time.sleep(3)
        if original["RGB_ENABLED"] == "0":
            self.send("!RGB_OFF")

    def connect(self):
        rows = self.http.get("device/ports").raise_for_status().json()["ports"]
        ports = [r for r in rows if r.get("serial_number") == self.args.serial and r.get("available")]
        require(len(ports) == 1, "未唯一识别目标 USB")
        port = ports[0]["device"]
        require(not self.http.get("status").raise_for_status().json().get("port_open"), "当前服务已连接")
        result = self.http.post("device/connect", json={"port": port, "baudrate": 115200})
        require(result.status_code == 200, result.text)
        self.session = result.json()["status"]["log_session_id"]
        for _ in range(50):
            state = self.http.get("status").raise_for_status().json()
            if state.get("log_session_id") == self.session and state.get("connected"):
                break
            time.sleep(0.1)
        self.record("sessions.jsonl", {"port": ports[0], "state": self.state()})
        print("USB", self.session, port, flush=True)

    def disconnect(self):
        state = self.http.get("status").raise_for_status().json()
        require(state.get("log_session_id") == self.session and self.session
                and not state.get("enabled") and not state.get("active") and not state.get("queue")
                and not state.get("teaching") and not state.get("active_task_id"), "不可切换连接")
        self.http.post("device/disconnect").raise_for_status()
        self.session = None
        for _ in range(50):
            if not self.http.get("status").raise_for_status().json().get("port_open"):
                return
            time.sleep(0.1)
        raise RuntimeError("断开后未收到状态更新")

    def reboot(self, base):
        # 只有 REF 0 不会同时重启电机子板。受理回执与新枚举必须分别取得。
        require(base["mode"] == 2 and base["speed"] == "GetSpeed OK SPEED:45.00"
                and not self.state().get("hand_reference"), "重启无法保留当前易失参数")
        previous = self.session
        before = self.status()
        self.send("#REBOOT 0")
        absent = False
        for _ in range(180):
            found = any(p.get("serial_number") == self.args.serial and p.get("available")
                        for p in self.http.get("device/ports").raise_for_status().json()["ports"])
            if not found:
                absent = True
            elif absent:
                break
            time.sleep(0.06)
        self.record("usb.jsonl", {"session": previous, "disappeared": absent, "returned": found})
        self.disconnect()
        require(absent and found, "未见完整 USB 重枚举，请现场复核，禁止重发")
        time.sleep(3)
        self.connect()
        after = self.status()
        require(self.session != previous and int(after["CAN_RX"]) < int(before["CAN_RX"]), "复位证据不足")

    def run(self):
        health = self.http.get("health").raise_for_status().json()
        require(health["ok"] and health["runtime"] == self.args.runtime, health)
        catalog = self.http.get("device/commands").raise_for_status().json()["commands"]
        self.record("versions.jsonl", {"health": health, "commands": catalog})
        self.connect()
        try:
            base = self.baseline()
            self.record("snapshots.jsonl", {"initial": base})
            for group in self.args.steps:
                print("BEGIN", group, flush=True)
                getattr(self, group)(base)
                final = self.baseline()
                self.record("snapshots.jsonl", {"after": group, "final": final})
                for sample in (base, final):
                    sample["status"].pop("CAN_RX", None)
                require(final == base, f"验收后参数与基线不一致：{group}")
                print("PASS", group, self.count, flush=True)
        finally:
            if self.session:
                self.disconnect()
            self.http.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--runtime", required=True, choices=("serial", "ros2_embedded"))
    parser.add_argument("--port", type=int, required=True)
    parser.add_argument("--serial", required=True)
    parser.add_argument("--folder", type=Path, required=True)
    parser.add_argument("--steps", nargs="+", default=["queries"],
                        choices=("queries", "write_parameters", "modes", "lights", "reboot"))
    Audit(parser.parse_args()).run()
