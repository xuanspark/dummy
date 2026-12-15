"""只读采集USB整包边界应答，不运动、不清缓冲、不超时补发。"""

import argparse
import csv
from datetime import datetime
import hashlib
import json
from pathlib import Path
import re
import time

import serial


def stamp():
    return datetime.now().astimezone().isoformat(timespec="milliseconds")


class Capture:
    def __init__(self, port, folder):
        self.folder = folder
        folder.mkdir(parents=True, exist_ok=False)
        self.raw = (folder / "wire.jsonl").open("x", encoding="utf-8", buffering=1)
        self.events = (folder / "transactions.jsonl").open("x", encoding="utf-8", buffering=1)
        self.pending = b""
        self.rows = []
        self.port = serial.Serial(port=None, baudrate=115200, timeout=0.02, write_timeout=1)
        self.port.dtr = False
        self.port.rts = False
        self.port.port = port
        self.port.open()

    def record(self, direction, data):
        self.raw.write(json.dumps({"timestamp": stamp(), "direction": direction,
                                   "hex": data.hex(), "bytes": len(data)}, ensure_ascii=False) + "\n")

    def query(self, request, command, group, expected_bytes=None):
        if command not in {"#STATUS", "#GETLPOS"}:
            raise ValueError("只允许只读STATUS和GETLPOS查询")
        payload = f"T:{request} {command}\n".encode("ascii")
        started = time.perf_counter()
        row = {"timestamp": stamp(), "group": group, "request": request,
               "command": command, "expected_bytes": expected_bytes,
               "response_bytes": None, "latency_ms": None, "success": False, "lines": []}
        self.record("TX", payload)
        self.port.write(payload)
        self.port.flush()
        prefix = f"R:{request} ".encode("ascii")
        try:
            while time.perf_counter() - started < 3:
                chunk = self.port.read(self.port.in_waiting or 1)
                if chunk:
                    self.record("RX", chunk)
                    self.pending += chunk
                while b"\n" in self.pending:
                    line, _, self.pending = self.pending.partition(b"\n")
                    line += b"\n"
                    if not line.startswith(prefix):
                        continue
                    text = line[len(prefix):].decode("ascii", errors="replace").rstrip("\r\n")
                    row["lines"].append(text)
                    terminal = text == "Status End" if command == "#STATUS" else text.startswith("GetLPos OK ")
                    if "Error:" in text:
                        raise RuntimeError("设备拒绝查询：" + text)
                    if terminal:
                        row["response_bytes"] = len(line)
                        row["latency_ms"] = round((time.perf_counter() - started) * 1000, 4)
                        row["success"] = expected_bytes is None or len(line) == expected_bytes
                        return row
            raise TimeoutError("查询3秒超时，停止后续查询，不补发")
        except Exception as error:
            row["error"] = str(error)
            raise
        finally:
            self.rows.append(row)
            self.events.write(json.dumps(row, ensure_ascii=False) + "\n")

    @staticmethod
    def verify_idle(row):
        text = "\n".join(row["lines"])
        if not all(token in text for token in (
            "STATE:NORMAL", "ENABLED:0 HOMED:0 ACTIVE:0 QUEUE:0", "FAULT:none"
        )):
            raise RuntimeError("未确认普通状态、整机失能和空队列，不继续采集")

    def close(self):
        self.port.close()
        self.raw.close()
        self.events.close()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", default="COM3")
    parser.add_argument("--folder", type=Path, required=True)
    args = parser.parse_args()
    capture = Capture(args.port, args.folder)
    summary = {"started_at": stamp(), "port": args.port, "scope": "只读USB查询，不执行运动",
               "historical_evidence_replaced": False, "completed": False}
    try:
        initial = capture.query(700000001, "#STATUS", "initial_status")
        capture.verify_idle(initial)
        sample = capture.query(1, "#GETLPOS", "length_probe")
        base = sample["response_bytes"] - 1
        summary["response_base_bytes"] = base
        summary["initial_status"] = initial["lines"]
        for length in (63, 64, 65):
            digits = length - base
            if not 1 <= digits <= 10:
                raise ValueError(f"当前位姿文本无法构造{length}字节应答，不改变位姿")
            for index in range(30):
                # 顺序事务可复用短编号；任何超时立即退出，不继续复用。
                request = 10 ** (digits - 1) + index % (9 * 10 ** (digits - 1))
                if request > 2147483647:
                    raise ValueError("事务号超出协议范围")
                capture.query(request, "#GETLPOS", f"length_{length}", length)
            capture.verify_idle(capture.query(700000010 + length, "#STATUS", "between_lengths"))
        for index in range(30):
            row = capture.query(710000001 + index, "#STATUS", "status_control")
            capture.verify_idle(row)
        final = capture.query(720000001, "#STATUS", "final_status")
        capture.verify_idle(final)
        summary["final_status"] = final["lines"]
        summary["completed"] = True
    except Exception as error:
        summary["error"] = str(error)
    finally:
        capture.close()
        summary["ended_at"] = stamp()
        summary["groups"] = {}
        for group in ("length_63", "length_64", "length_65", "status_control"):
            rows = [row for row in capture.rows if row["group"] == group]
            delays = [row["latency_ms"] for row in rows if row["latency_ms"] is not None]
            summary["groups"][group] = {"attempts": len(rows), "passed": sum(row["success"] for row in rows),
                "mean_ms": round(sum(delays) / len(delays), 4) if delays else None,
                "max_ms": max(delays) if delays else None}
        summary["transaction_count"] = len(capture.rows)
        summary["passed"] = summary["completed"] and all(
            group["attempts"] == group["passed"] == 30 for group in summary["groups"].values())
        fields = ["timestamp", "group", "request", "command", "expected_bytes",
                  "response_bytes", "latency_ms", "success"]
        with (args.folder / "逐笔通信记录.csv").open("x", encoding="utf-8-sig", newline="") as stream:
            writer = csv.DictWriter(stream, fields, extrasaction="ignore", lineterminator="\n")
            writer.writeheader()
            writer.writerows(capture.rows)
        summary["sha256"] = {path.name: hashlib.sha256(path.read_bytes()).hexdigest()
                             for path in args.folder.iterdir() if path.is_file()}
        (args.folder / "采集摘要.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(json.dumps(summary, ensure_ascii=False, indent=2))
    raise SystemExit(0 if summary["passed"] else 1)


if __name__ == "__main__":
    main()
