"""采集论文补测原始数据，不自动重试运动，不覆盖历史记录。"""

import argparse
from datetime import datetime
import json
from pathlib import Path
import re
import time

from robot_link.transport import SerialLink


HOME = [0, 0, 90, 0, 0, 0]
REST = [0, -75, 180, 0, 0, 0]


class TimedLink(SerialLink):
    def __init__(self, *args):
        self.timings = {}
        super().__init__(*args)

    def record(self, direction, text, **metadata):
        stamp = time.perf_counter_ns()
        match = re.match(r"[TR]:(\d+) (.*)", text)
        if match:
            timing = self.timings.setdefault(int(match[1]), {})
            if direction == "tx":
                timing["sent_ns"] = stamp
            elif direction == "rx":
                timing.setdefault("first_rx_ns", stamp)
                timing["last_rx_ns"] = stamp
        super().record(direction, text, **metadata)


class Bench:
    def __init__(self, folder, port):
        self.folder = Path(folder)
        self.folder.mkdir(parents=True, exist_ok=True)
        self.port = port
        self.link = None
        self.counter = 0
        self.output = (self.folder / "transactions.jsonl").open("a", encoding="utf-8", buffering=1)
        self.cases = (self.folder / "cases.jsonl").open("a", encoding="utf-8", buffering=1)
        self.moving = False

    def event(self, case, **data):
        row = {"at": datetime.now().astimezone().isoformat(), "case": case, **data}
        self.cases.write(json.dumps(row, ensure_ascii=False) + "\n")
        print(json.dumps(row, ensure_ascii=False), flush=True)
        return row

    def open(self):
        self.counter += 1
        self.link = TimedLink(self.port, 115200, self.folder / f"connection_{self.counter:02}")

    def query(self, command, group, timeout=2):
        if self.link is None:
            raise ConnectionError("串口尚未连接，不能发送实验命令")
        item = self.link.begin(command)
        started = time.perf_counter_ns()
        row = {"at": datetime.now().astimezone().isoformat(), "group": group,
               "request": item["id"], "command": command, "timeout_s": timeout}
        try:
            result = self.link.finish(item, timeout)
            row.update(result, success=True)
        except Exception as error:
            row.update(success=False, error=str(error), lines=list(item["lines"]))
            raise
        finally:
            timing = self.link.timings.get(item["id"], {})
            row.update(timing)
            row["call_elapsed_ms"] = (time.perf_counter_ns() - started) / 1e6
            if "first_rx_ns" in timing and "sent_ns" in timing:
                row["first_response_ms"] = (timing["first_rx_ns"] - timing["sent_ns"]) / 1e6
                row["terminal_response_ms"] = (timing["last_rx_ns"] - timing["sent_ns"]) / 1e6
            self.output.write(json.dumps(row, ensure_ascii=False) + "\n")
        return row

    def status(self, group):
        status = self.query("#STATUS", group)
        position = self.query("#GETJPOS", group)
        text = " ".join(status["lines"])
        def tag(name):
            match = re.search(rf"\b{name}:([^\s]+)", text)
            if match is None:
                raise ValueError(f"设备状态缺少字段：{name}")
            return match[1]
        joints = next(line for line in position["lines"] if line.startswith("GetJPos OK "))
        hand = re.search(r"HD\[7\] (\w+).*?angle=([\-\d.]+)", text)
        nodes = re.findall(r"(?:J|HD)\[(\d)\] (OL|NL)", text)
        return {"state": tag("STATE"), "fault": tag("FAULT"), "enabled": tag("ENABLED") == "1",
                "homed": tag("HOMED") == "1", "active": tag("ACTIVE") == "1", "queue": int(tag("QUEUE")),
                "firmware": tag("FW"), "joints_deg": list(map(float, joints.split()[2:8])),
                "hand_raw_deg": float(hand[2]) if hand else None, "hand_online": bool(hand and hand[1] == "OL"),
                "closed_deg": float(tag("CLOSED")), "opened_deg": float(tag("OPENED")),
                "hand_calibrated": tag("HAND_CAL") == "1", "all_online": len(nodes) == 7 and all(n[1] == "OL" for n in nodes),
                "status_request": status["request"], "position_request": position["request"]}

    def ready(self, state, enabled=False):
        if state["fault"] != "none" or state["state"] != "NORMAL" or not state["all_online"] or state["active"] or state["queue"]:
            raise RuntimeError("设备状态不满足继续测试条件")
        if enabled and not state["enabled"]:
            raise RuntimeError("机械臂尚未使能")

    def move(self, target, group, speed=5):
        self.ready(self.status(group + "_before"), enabled=True)
        command = "&" + ",".join(str(value) for value in [*target, speed])
        self.query(command, group, timeout=60)
        state = self.status(group + "_after")
        self.ready(state, enabled=True)
        error = max(abs(a - b) for a, b in zip(target, state["joints_deg"]))
        self.event(group, target_deg=target, actual=state, max_error_deg=error, passed=error <= 0.5)
        if error > 0.5:
            raise RuntimeError("六轴回读超出预定误差阈值")

    def basic(self):
        for number in range(1, 11):
            started = time.perf_counter_ns()
            self.open()
            state = self.status(f"B01_{number:02}")
            self.event("B01", iteration=number, connection_and_readback_ms=(time.perf_counter_ns() - started) / 1e6,
                       actual=state, passed=True, device_ready=state["all_online"] and state["fault"] == "none")
            if number != 10:
                assert self.link is not None
                self.link.close()
                self.link = None
                time.sleep(0.1)
        for number in range(1, 101):
            state = self.status(f"B02_{number:03}")
        self.event("B02", samples=100, passed=True)
        for command in ["#GETLIMIT", "#GETPID", "#GETSPEED", "#GETCMDMODE", "#ONLINE"]:
            try:
                self.query(command, "A_inventory", timeout=5)
            except ValueError as error:
                self.event("A_inventory_failure", command=command, error=str(error), passed=False)

    def motion(self):
        initial = self.status("motion_initial")
        self.ready(initial)
        self.moving = True
        self.query("!START", "prepare_start", timeout=60)
        self.query("!HOME", "prepare_home", timeout=60)
        state = self.status("prepare_after")
        self.ready(state, enabled=True)
        self.event("prepare", actual=state, passed=state["homed"])
        if not state["homed"]:
            raise RuntimeError("HOME状态未建立")
        for axis in range(6):
            for sign in (1, -1):
                for repeat in range(1, 4):
                    target = HOME.copy()
                    target[axis] += sign * 2
                    self.move(target, f"B03_J{axis + 1}_{sign}_{repeat}")
                    self.move(HOME, f"B03_return_J{axis + 1}_{sign}_{repeat}")
        for repeat in range(1, 6):
            target = HOME.copy()
            target[0] = 2
            self.move(target, f"B04_depart_{repeat}")
            row = self.query("!HOME", f"B04_{repeat}", timeout=60)
            state = self.status(f"B04_after_{repeat}")
            self.ready(state, enabled=True)
            error = max(abs(a - b) for a, b in zip(HOME, state["joints_deg"]))
            passed = error <= 0.5 and state["homed"]
            self.event("B04", iteration=repeat, actual=state, elapsed_ms=row["terminal_response_ms"], passed=passed)
            if not passed:
                raise RuntimeError("HOME回读验证失败")
        self.query("!HD_O", "hand_reference", timeout=20)
        for repeat in range(1, 21):
            for command, percent in (("!HD_C", 0), ("!HD_O", 100)):
                row = self.query(command, f"B05_{repeat}_{percent}", timeout=20)
                state = self.status(f"B05_after_{repeat}_{percent}")
                self.ready(state, enabled=True)
                target = state["closed_deg"] + percent / 100 * (state["opened_deg"] - state["closed_deg"])
                error = abs(state["hand_raw_deg"] - target)
                limit = abs(state["opened_deg"] - state["closed_deg"]) * 0.02
                passed = state["hand_online"] and state["hand_calibrated"] and error <= limit
                self.event("B05", iteration=repeat, command=command, target_raw_deg=target, target_percent=percent,
                           actual=state, hand_error_deg=error, allowed_error_deg=limit, passed=passed)
                if not passed:
                    raise RuntimeError("手爪回读验证失败")
        for loop in range(1, 3):
            for point, (j1, percent) in enumerate(((2, 20), (4, 50), (0, 80)), 1):
                target = HOME.copy()
                target[0] = j1
                self.move(target, f"seven_loop_{loop}_point_{point}")
                self.query(f"!HD_POS {percent}", f"seven_hand_{loop}_{point}", timeout=20)
                state = self.status(f"seven_after_{loop}_{point}")
                self.ready(state, enabled=True)
                raw = state["closed_deg"] + percent / 100 * (state["opened_deg"] - state["closed_deg"])
                error = abs(state["hand_raw_deg"] - raw)
                limit = abs(state["opened_deg"] - state["closed_deg"]) * 0.02
                self.event("seven_channel", loop=loop, point=point, target_deg=target, target_percent=percent,
                           target_raw_deg=raw, actual=state, hand_error_deg=error, allowed_error_deg=limit, passed=error <= limit)
                if error > limit:
                    raise RuntimeError("七通道回放手爪误差超限")

    def controls(self):
        if self.link is None:
            raise ConnectionError("串口尚未连接，不能测试运动控制")
        self.query("#CMDMODE 1", "control_mode")
        for kind in ("B06", "B07"):
            for repeat in range(1, 5):
                self.ready(self.status(f"{kind}_before_{repeat}"), enabled=True)
                items = []
                targets = ([4, 0, 90, 0, 0, 0], [-4, 0, 90, 0, 0, 0], HOME)
                for target in targets:
                    command = "&" + ",".join(str(v) for v in [*target, 2])
                    item = self.link.begin(command)
                    items.append(item)
                    time.sleep(0.03)
                time.sleep(0.12)
                interrupted = time.monotonic()
                self.query("!PAUSE" if kind == "B06" else "!STOP", f"{kind}_interrupt_{repeat}", timeout=5)
                state = self.status(f"{kind}_held_{repeat}")
                expected = "PAUSED" if kind == "B06" else "EMERGENCY_STOP"
                # 固件在当前动作完成后暂停，等待状态转换，保留首次应答及等待时间。
                deadline = time.monotonic() + 20
                while kind == "B06" and state["state"] == "PAUSE_PENDING":
                    if state["fault"] != "none" or not state["all_online"] or time.monotonic() >= deadline:
                        raise RuntimeError("暂停等待超时或设备异常，未恢复")
                    time.sleep(0.05)
                    state = self.status(f"{kind}_pause_pending_{repeat}")
                self.event(kind + "_transition", iteration=repeat, actual=state,
                           elapsed_s=time.monotonic() - interrupted, passed=state["state"] == expected)
                time.sleep(0.25)
                held = self.status(f"{kind}_held_again_{repeat}")
                stable = max(abs(a - b) for a, b in zip(state["joints_deg"], held["joints_deg"])) <= 0.5
                valid = (state["state"] == held["state"] == expected and stable
                         and state["fault"] == held["fault"] == "none"
                         and state["all_online"] and held["all_online"])
                self.event(kind + "_hold", iteration=repeat, before=state, after=held, passed=valid)
                if not valid:
                    raise RuntimeError("暂停或停止状态不符合预期，未恢复")
                self.query("!RESUME", f"{kind}_resume_{repeat}", timeout=5)
                for item in items:
                    row = {"at": datetime.now().astimezone().isoformat(), "group": f"{kind}_queued_{repeat}",
                           "request": item["id"], "command": item["command"], "timeout_s": 60}
                    try:
                        row.update(self.link.finish(item, timeout=60), success=True)
                    except Exception as error:
                        row.update(success=False, error=str(error), lines=list(item["lines"]))
                        raise
                    finally:
                        row.update(self.link.timings.get(item["id"], {}))
                        self.output.write(json.dumps(row, ensure_ascii=False) + "\n")
                final = self.status(f"{kind}_final_{repeat}")
                self.ready(final, enabled=True)
                error = max(abs(a - b) for a, b in zip(HOME, final["joints_deg"]))
                self.event(kind, iteration=repeat, actual=final, passed=error <= 0.5,
                           queue_policy="保留队列并在本次已授权测试中显式恢复")
                if error > 0.5:
                    raise RuntimeError("恢复后最终位置不符合预期")
        for repeat in range(1, 5):
            self.move(HOME, f"B08_{repeat}")
        self.query("#CMDMODE 2", "restore_mode")

    def cleanup(self):
        self.query("!CLOSE", "cleanup_rest_disable", timeout=60)
        state = self.status("cleanup_final")
        self.ready(state)
        error = max(abs(a - b) for a, b in zip(REST, state["joints_deg"]))
        passed = error <= 0.5 and not state["enabled"]
        self.event("cleanup", actual=state, max_error_deg=error, passed=passed)
        if not passed:
            raise RuntimeError("收尾未达到REST失能状态")
        self.moving = False

    def stability(self, minutes):
        self.ready(self.status("stability_initial"), enabled=True)
        started = time.monotonic()
        self.event("C04_started", requested_minutes=minutes,
                   scope="有人监护的空载J1小幅往返；不等于带物抓取稳定性")
        cycles = 0
        while time.monotonic() - started < minutes * 60:
            for j1 in (2, -2, 0):
                target = HOME.copy()
                target[0] = j1
                self.move(target, f"C04_cycle_{cycles + 1}_j1_{j1}")
            cycles += 1
            self.event("C04_cycle", cycle=cycles, elapsed_s=time.monotonic() - started, passed=True)
            time.sleep(0.2)
        self.event("C04_completed", cycles=cycles, elapsed_s=time.monotonic() - started, passed=True)

    def run(self, motion=False, controls=False, resume=False, stability_minutes=0, stability_only=False):
        try:
            if resume:
                self.open()
            else:
                self.basic()
            if stability_only:
                self.ready(self.status("stability_prepare"))
                self.moving = True
                self.query("!START", "stability_start", timeout=60)
                self.query("!HOME", "stability_home", timeout=60)
                self.stability(stability_minutes)
                self.cleanup()
            elif motion:
                self.motion()
                if controls:
                    self.controls()
                if stability_minutes:
                    self.stability(stability_minutes)
                self.cleanup()
            elif controls:
                self.ready(self.status("controls_initial"), enabled=True)
                self.moving = True
                self.controls()
                self.cleanup()
            self.event("session_complete", passed=True)
        except Exception as error:
            self.event("session_aborted", error=str(error), passed=False)
            if self.moving and self.link:
                try:
                    self.query("!STOP", "failure_stop", timeout=4)
                    self.event("failure_state", actual=self.status("failure_state"))
                except Exception as stop_error:
                    self.event("failure_stop_error", error=str(stop_error))
            raise
        finally:
            if self.link:
                self.link.close()
            self.output.close()
            self.cases.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--folder", required=True)
    parser.add_argument("--port", default="COM3")
    parser.add_argument("--motion", action="store_true")
    parser.add_argument("--controls", action="store_true")
    parser.add_argument("--resume", action="store_true")
    parser.add_argument("--stability-minutes", type=float, default=0)
    parser.add_argument("--stability-only", action="store_true")
    args = parser.parse_args()
    if not 0 <= args.stability_minutes <= 120 or (args.stability_only and not args.stability_minutes):
        parser.error("连续运行时长必须大于0且不超过120分钟")
    Bench(args.folder, args.port).run(args.motion, args.controls, args.resume, args.stability_minutes, args.stability_only)
