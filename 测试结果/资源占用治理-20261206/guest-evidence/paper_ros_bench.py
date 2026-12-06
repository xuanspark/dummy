"""通过真实HTTP与ROS链路补测；单独保存请求、结果与设备状态。"""

import argparse
from datetime import datetime
import json
from pathlib import Path
import time
import urllib.error
import urllib.request


VERSION = "1.1.0"
HOME = [0.0, 0.0, 90.0, 0.0, 0.0, 0.0]
REST = [0.0, -75.0, 180.0, 0.0, 0.0, 0.0]
TERMINAL = {"succeeded", "failed", "stopped", "canceled", "interrupted"}


class Bench:
    def __init__(self, base, folder):
        self.base = base.rstrip("/")
        self.folder = Path(folder)
        self.folder.mkdir(parents=True, exist_ok=False)
        self.output = (self.folder / "http.jsonl").open("x", encoding="utf-8", buffering=1)
        self.events = (self.folder / "cases.jsonl").open("x", encoding="utf-8", buffering=1)

    def event(self, case, **fields):
        row = {"at": datetime.now().astimezone().isoformat(), "case": case, **fields}
        self.events.write(json.dumps(row, ensure_ascii=False, allow_nan=False) + "\n")
        print(json.dumps(row, ensure_ascii=False), flush=True)
        return row

    def call(self, method, path, body=None, expected=200):
        started = time.perf_counter_ns()
        request = urllib.request.Request(
            self.base + path, method=method,
            data=json.dumps(body, ensure_ascii=False).encode("utf-8") if body is not None else None,
            headers={"Content-Type": "application/json"},
        )
        row = {"at": datetime.now().astimezone().isoformat(), "method": method, "path": path, "request": body}
        try:
            try:
                response = urllib.request.urlopen(request, timeout=105)
            except urllib.error.HTTPError as error:
                response = error
            with response:
                row.update(status=response.code, response=json.loads(response.read()))
            if row["status"] != expected:
                raise RuntimeError(f"接口返回异常：{path}，{row['status']}，{row['response']}")
            return row["response"]
        except Exception as error:
            row["error"] = str(error)
            raise
        finally:
            row["elapsed_ms"] = (time.perf_counter_ns() - started) / 1e6
            self.output.write(json.dumps(row, ensure_ascii=False, allow_nan=False) + "\n")

    def command(self, value):
        return self.call("POST", "/api/device/command", {"command": value, "confirmed": True})

    def wait_status(self, predicate, timeout=5):
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            state = self.call("GET", "/api/status")
            if predicate(state):
                return state
            time.sleep(0.1)
        raise TimeoutError("设备状态未在时限内满足预期")

    def ready(self, enabled=False):
        state = self.wait_status(lambda value: value.get("connected"))
        if state.get("simulation") is not False or state.get("state") != "NORMAL" or state.get("fault") != "none":
            raise RuntimeError("未连接真实设备或设备状态异常")
        if state.get("teaching") or state.get("active") or state.get("queue") or state.get("active_task_id") or state.get("requires_review"):
            raise RuntimeError("设备正在操作或结果待核对，不继续运动")
        if enabled and not state.get("enabled"):
            raise RuntimeError("设备尚未使能")
        return state

    def point(self, j1=0.0, hand=None, dwell_ms=0):
        return {
            "joints_deg": [float(j1), *HOME[1:]], "speed": 2.0,
            "hand_action": "none" if hand is None else "percent",
            "hand_percent": 0.0 if hand is None else float(hand),
            "dwell_ms": dwell_ms,
        }

    def submit(self, name, points, loops=1, require_enabled=True):
        self.ready(enabled=require_enabled)
        program = self.call("POST", "/api/programs", {
            "name": f"论文ROS实机-{name}-{time.time_ns()}",
            "note": "低速空载实机链路验证；不计入GUI与实体示教人工效率对比。",
            "points": points,
        }, expected=201)
        response = self.call("POST", f"/api/programs/{program['id']}/run", {
            "loops": loops, "speed_scale": 1.0, "start_index": 0,
        }, expected=202)
        self.event("task_submitted", scenario=name, task_id=response["task_id"], program=program, loops=loops)
        return response["task_id"]

    def wait_task(self, task_id, states=TERMINAL, timeout=90):
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            task = self.call("GET", f"/api/tasks/{task_id}")
            if task["state"] in states:
                return task
            if task["state"] in TERMINAL:
                raise RuntimeError(f"任务提前结束：{task['state']}，{task['progress']}")
            time.sleep(0.1)
        raise TimeoutError("任务未在时限内完成，不自动重试")

    def run_program_case(self, scenario):
        if scenario == "single":
            task_id = self.submit(scenario, [self.point(2.0)])
        elif scenario == "multi":
            task_id = self.submit(scenario, [self.point(2.0, 0), self.point(-2.0, 50), self.point(0.0, 100)], loops=2)
        else:
            task_id = self.submit(scenario, [self.point(2.0, dwell_ms=5000), self.point(0.0)])
            self.wait_task(task_id, {"dwelling"})
            response = self.call("POST", f"/api/tasks/{task_id}/control", {
                "command": "pause" if scenario == "pause" else scenario,
            })
            if not response.get("accepted"):
                raise RuntimeError("控制请求未受理")
            if scenario == "pause":
                self.wait_task(task_id, {"paused"})
                before = self.call("GET", "/api/status")
                time.sleep(0.5)
                after = self.call("GET", "/api/status")
                self.event("paused_snapshot", task_id=task_id, before=before, after=after)
                self.call("POST", f"/api/tasks/{task_id}/control", {"command": "resume"})
        result = self.wait_task(task_id)
        expected = {"stop": "stopped", "cancel": "canceled"}.get(scenario, "succeeded")
        passed = result["state"] == expected
        state = self.wait_status(lambda value: value.get("active_task_id") is None)
        self.event("task_result", scenario=scenario, task_id=task_id, passed=passed,
                   expected=expected, result=result, status=state)
        if not passed:
            raise RuntimeError("任务最终结果不符合预期")

    def run(self, args):
        self.event("conditions", version=VERSION, scenario=args.scenario, base=self.base,
                   monitored=True, unloaded=True, ballbar_disconnected=True,
                   source="HTTP接口驱动真实ROS任务，不作为人工GUI录入计时")
        if args.scenario == "connect":
            if not args.pty or not args.pty.startswith("/dev/pts/"):
                raise ValueError("必须指定本次转接生成的伪终端路径")
            result = self.call("POST", "/api/device/connect", {"port": args.pty, "baudrate": 115200})
            state = self.wait_status(lambda value: value.get("connected"))
            passed = state.get("simulation") is False
            self.event("connected", result=result, status=state, passed=passed)
            if not passed:
                raise RuntimeError("连接结果不是实机模式")
        elif args.scenario == "prepare":
            initial = self.ready()
            if not initial["enabled"]:
                self.command("!START")
            self.command("!HOME")
            self.command("!HD_O")
            state = self.wait_status(lambda value: value.get("enabled") and value.get("homed") and value.get("hand_reference"))
            passed = max(abs(a - b) for a, b in zip(state["joints_deg"], HOME)) <= 0.5
            self.event("prepared", passed=passed, status=state)
            if not passed:
                raise RuntimeError("HOME位置未核验通过")
        elif args.scenario in {"single", "multi", "pause", "stop", "cancel"}:
            self.run_program_case(args.scenario)
        elif args.scenario == "disabled_reject":
            state = self.ready()
            if state.get("enabled"):
                raise RuntimeError("失能拒绝测试要求设备已失能")
            before = self.call("GET", "/api/device/logs")
            task_id = self.submit("失能保护拒绝", [self.point()], require_enabled=False)
            result = self.wait_task(task_id)
            after = self.call("GET", f"/api/device/logs?after={before['cursor']}")
            movements = [row for row in after["entries"] if row["direction"] == "tx" and row["text"].split(" ", 1)[-1].startswith("&")]
            passed = result["state"] == "failed" and result["progress"].get("completed_points", 0) == 0 and not movements
            self.event("disabled_goal_rejected", task_id=task_id, passed=passed, result=result, motion_tx_count=len(movements))
            if not passed:
                raise RuntimeError("失能状态未按预期拒绝运动")
        elif args.scenario == "readonly":
            self.ready()
            for command in ("#STATUS", "#GETJPOS", "#ONLINE", "#GETLIMIT", "#GETPID", "#GETSPEED", "#GETCMDMODE"):
                self.command(command)
            self.event("readonly_inventory", passed=True, status=self.ready())
        elif args.scenario == "cleanup":
            self.ready()
            self.command("!CLOSE")
            state = self.wait_status(lambda value: value.get("enabled") is False and value.get("homed") is False)
            passed = state.get("state") == "NORMAL" and state.get("fault") == "none" and not state.get("active") and state.get("queue") == 0
            passed = passed and max(abs(a - b) for a, b in zip(state["joints_deg"], REST)) <= 0.5
            hand_range = abs(state.get("hand_opened_deg", 0) - state.get("hand_closed_deg", 0))
            hand_error = abs(state["hand_raw_deg"] - state["hand_closed_deg"]) if state.get("hand_raw_deg") is not None else None
            passed = passed and state.get("hand_online") and hand_error is not None and hand_error <= max(0.5, hand_range * 0.02)
            self.event("cleanup", passed=passed, status=state, hand_error_deg=hand_error)
            if not passed:
                raise RuntimeError("REST失能状态未通过核验")
        elif args.scenario == "status":
            self.event("status_snapshot", status=self.call("GET", "/api/status"))
        elif args.scenario == "disconnect":
            state = self.ready()
            if state.get("enabled"):
                raise RuntimeError("仅在REST失能后断开测试连接")
            result = self.call("POST", "/api/device/disconnect")
            self.event("disconnected", result=result, status=self.wait_status(lambda value: not value.get("connected")))
        self.event("scenario_completed", scenario=args.scenario, passed=True)


def main():
    parser = argparse.ArgumentParser(description="真实ROS链路补测")
    parser.add_argument("--base", default="http://192.168.2.5:8017")
    parser.add_argument("--folder", required=True)
    parser.add_argument("--scenario", choices=("connect", "prepare", "single", "multi", "pause", "stop", "cancel", "readonly", "cleanup", "status", "disconnect", "disabled_reject"), required=True)
    parser.add_argument("--pty")
    args = parser.parse_args()
    bench = Bench(args.base, args.folder)
    try:
        bench.run(args)
    except BaseException as error:
        bench.event("scenario_failed", scenario=args.scenario, error=str(error), passed=False)
        if args.scenario not in {"connect", "readonly", "status", "disconnect", "disabled_reject"}:
            try:
                bench.event("failure_stop_requested", result=bench.command("!STOP"))
            except Exception as stop_error:
                bench.event("failure_stop_unconfirmed", error=str(stop_error))
        raise
    finally:
        bench.output.close()
        bench.events.close()


if __name__ == "__main__":
    main()
