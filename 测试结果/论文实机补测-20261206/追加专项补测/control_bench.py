"""低速空载控制专项：保存事务、回读和逐项结果，首次异常即停止。"""

import argparse
from datetime import datetime
import json
from pathlib import Path
import sys
import time

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "test"))
from live_session import Session

VERSION = "1.0.0"
HOME = [0, 0, 90, 0, 0, 0]


class Bench:
    def __init__(self, folder):
        folder.mkdir(parents=True, exist_ok=False)
        self.stream = (folder / "cases.jsonl").open("x", encoding="utf-8", buffering=1)
        self.session = Session("COM3", folder / "serial")

    def record(self, event, **fields):
        row = {"at": datetime.now().astimezone().isoformat(),
               "monotonic_ns": time.monotonic_ns(), "event": event,
               "tool_version": VERSION, **fields}
        self.stream.write(json.dumps(row, ensure_ascii=False) + "\n")
        print(json.dumps(row, ensure_ascii=False), flush=True)

    def wait_line(self, request, predicate, timeout=90):
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            if self.session.reader_error:
                raise ConnectionError(self.session.reader_error)
            with self.session.lock:
                lines = list(self.session.items[request]["lines"])
            for line in lines:
                if " Error:" in line:
                    raise RuntimeError(line)
                if predicate(line):
                    return line
            time.sleep(0.01)
        raise TimeoutError(f"事务{request}未出现预期事件")

    def command(self, command, timeout=90):
        request = self.session.send(command)
        terminal = self.session.wait(request, timeout)
        if " Error:" in terminal or " Replaced " in terminal:
            raise RuntimeError(terminal)
        return request

    def state(self, state=None, active=None, queue=None):
        request = self.command("#STATUS", 3)
        text = "\n".join(self.session.items[request]["lines"])
        assert "FAULT:none " in text, text
        for node in range(1, 8):
            assert (f"J[{node}] OL" if node < 7 else "HD[7] OL") in text, text
        if state is not None:
            assert f"STATE:{state}" in text, text
        if active is not None:
            assert f"ACTIVE:{active} " in text, text
        if queue is not None:
            assert f"QUEUE:{queue}" in text, text
        return text

    def pose(self, target=None):
        request = self.command("#GETJPOS", 3)
        text = self.session.items[request]["lines"][-1]
        values = [float(value) for value in text.split()[2:8]]
        if target is not None:
            assert max(abs(a - b) for a, b in zip(values, target)) <= 0.5, values
        return values

    def begin(self, command):
        request = self.session.send(command)
        self.wait_line(request, lambda line: line == "Task Executing", 5)
        return request

    def done(self, request):
        terminal = self.session.wait(request, 90)
        assert " OK" in terminal and " Error:" not in terminal, terminal

    def move(self, target):
        return "&" + ",".join(str(value) for value in target) + ",1"

    def no_execution(self, request):
        assert "Task Executing" not in self.session.items[request]["lines"]

    def case(self, name, home_action=False, stop=False):
        self.state("NORMAL", 0, 0)
        self.pose(HOME)
        if home_action:
            self.command(self.move([2, 0, 92, 0, 0, 0]))
        self.record("case_start", case=name)
        target = HOME if home_action else [4, 0, 90, 0, 0, 0]
        current = self.begin("!HOME" if home_action else self.move(target))
        queued = self.session.send(self.move(HOME))
        self.wait_line(queued, lambda line: line.startswith("Move Accepted"), 3)
        self.state("NORMAL", 1, 1)
        before = self.pose()
        if stop:
            self.command("!STOP", 3)
            status = self.state("EMERGENCY_STOP", 1, 1)
            first = self.pose()
            time.sleep(0.5)
            second = self.pose()
            assert max(abs(a - b) for a, b in zip(first, second)) <= 0.5, (first, second)
            self.no_execution(queued)
            self.record("stopped_readback", case=name, before=before,
                        first=first, second=second, status=status,
                        scope="编码器回读稳定性，不代表物理停止距离或停止时间")
        else:
            self.command("!PAUSE", 3)
            self.done(current)
            status = self.state("PAUSED", 0, 1)
            self.pose(target)
            self.no_execution(queued)
            self.record("paused_at_boundary", case=name, status=status)
        self.command("!RESUME", 3)
        if stop:
            self.done(current)
        self.done(queued)
        status = self.state("NORMAL", 0, 0)
        actual = self.pose(HOME)
        self.record("case_passed", case=name, actual=actual, status=status,
                    current_request=current, queued_request=queued)

    def run(self):
        self.state("NORMAL", 0, 0)
        self.pose(HOME)
        self.command("#CMDMODE 1", 3)
        for name, home_action, stop in (
            ("运动中暂停与恢复", False, False),
            ("运动中停止与恢复", False, True),
            ("HOME中暂停与恢复", True, False),
            ("HOME中停止与恢复", True, True),
        ):
            self.case(name, home_action, stop)
        self.command("#CMDMODE 2", 3)
        self.record("suite_passed", cases=4, final_status=self.state("NORMAL", 0, 0))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--folder", required=True, type=Path)
    args = parser.parse_args()
    bench = Bench(args.folder)
    try:
        bench.run()
    except BaseException as error:
        bench.record("suite_failed", error=repr(error))
        # 异常时只请求停止，不自动恢复残留动作。
        try:
            bench.command("!STOP", 3)
        except Exception as stop_error:
            bench.record("stop_failed", error=repr(stop_error))
        raise
    finally:
        bench.session.close()
        bench.stream.close()


if __name__ == "__main__":
    main()
