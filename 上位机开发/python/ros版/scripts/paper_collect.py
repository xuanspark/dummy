"""采集论文补测原始数据；只允许连接显式指定的隔离实验服务。"""

import argparse
from copy import deepcopy
from datetime import datetime, timezone
import json
from pathlib import Path
import time
import urllib.error
import urllib.request
from typing import Any


TERMINAL = {"succeeded", "failed", "stopped", "canceled", "interrupted"}


def stamp():
    return datetime.now(timezone.utc).isoformat()


class Experiment:
    def __init__(self, base, folder):
        self.base = base.rstrip("/")
        self.folder = Path(folder)
        self.folder.mkdir(parents=True, exist_ok=True)
        self.raw = (self.folder / "http.jsonl").open("x", encoding="utf-8", buffering=1)
        self.rows = []

    def request(self, method, path, body=None) -> tuple[int, Any]:
        start = time.perf_counter()
        sent = stamp()
        request = urllib.request.Request(
            self.base + path, method=method,
            data=None if body is None else json.dumps(body).encode(),
            headers={"Content-Type": "application/json"},
        )
        try:
            response = urllib.request.urlopen(request, timeout=15)
        except urllib.error.HTTPError as error:
            response = error
        text = response.read().decode()
        try:
            data = json.loads(text)
        except ValueError:
            data = text
        record = dict(sent_at=sent, received_at=stamp(), method=method, path=path,
                      request=body, status=response.code, response=data,
                      latency_ms=(time.perf_counter() - start) * 1000)
        self.raw.write(json.dumps(record, ensure_ascii=False) + "\n")
        return response.code, data

    def row(self, case, category, expected, actual, passed, **extra):
        row = dict(case=case, category=category, expected=expected, actual=actual,
                   passed=bool(passed), timestamp=stamp(), **extra)
        self.rows.append(row)
        with (self.folder / "cases.jsonl").open("a", encoding="utf-8") as output:
            output.write(json.dumps(row, ensure_ascii=False) + "\n")
        print(case, "PASS" if passed else "FAIL", flush=True)

    def wait(self, task_id, states=TERMINAL, timeout=45):
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            _, task = self.request("GET", f"/api/tasks/{task_id}")
            if task["state"] in states:
                return task
            time.sleep(0.05)
        raise TimeoutError(task_id)

    def idle(self):
        for _ in range(100):
            _, status = self.request("GET", "/api/status")
            if not status.get("active_task_id"):
                return
            time.sleep(0.05)
        raise TimeoutError("任务未释放")

    def program(self, name, points):
        code, data = self.request("POST", "/api/programs", {
            "name": name, "note": "论文补测隔离数据", "points": points,
        })
        if code != 201:
            raise RuntimeError(data)
        return data

    def run_program(self, program, loops=1, scale=1):
        self.idle()
        code, data = self.request("POST", f'/api/programs/{program["id"]}/run',
                                  {"loops": loops, "speed_scale": scale})
        if code != 202:
            raise RuntimeError(data)
        return data["task_id"]

    def inputs(self):
        base = dict(joints_deg=[0, 0, 90, 0, 0, 0], hand_action="none", hand_percent=0,
                    speed=5, dwell_ms=0, kind="manual")
        entries = []
        for index in range(10):
            point = deepcopy(base)
            point.update(joints_deg=[index * 2, index, 90 + index, -index, index, index],
                         hand_action=["none", "open", "close", "percent"][index % 4],
                         hand_percent=index * 10, speed=5 + index, dwell_ms=index * 10)
            entries.append((f"N{index+1:02}", "接口正常输入", point, 201))
        boundaries = [dict(joints_deg=[-170, -75, 35, -180, -100, -180]),
                      dict(joints_deg=[170, 90, 180, 180, 100, 180]),
                      dict(speed=100, hand_action="percent", hand_percent=100),
                      dict(dwell_ms=3600000, time_ms=4294967295),
                      dict(speed=0.1, hand_action="percent", hand_percent=0)]
        for index, values in enumerate(boundaries):
            entries.append((f"B{index+1:02}", "接口边界输入", base | values, 201))
        invalid = [dict(joints_deg=[171, 0, 90, 0, 0, 0]), dict(joints_deg=[]),
                   dict(speed="abc"), dict(dwell_ms=-1), dict(hand_percent=101)]
        for index, values in enumerate(invalid):
            entries.append((f"I{index+1:02}", "接口非法输入", base | values, 422))
        for case, category, point, expected in entries:
            code, result = self.request("POST", "/api/programs", {"name": case, "points": [point]})
            matches = code == expected
            if code == 201:
                saved = result["points"][0]
                matches = matches and all(saved[key] == value for key, value in point.items())
            self.row(case, category, expected, code, matches, input=point, saved=result)

    def programs(self):
        specs = [(1, 1, 5, [0]), (3, 1, 30, [500]*3), (5, 3, 30, [1000]*5),
                 (10, 1, 80, [0]*10), (3, 2, 30, [0, 200, 700])]
        for index, (count, loops, speed, dwells) in enumerate(specs):
            case = f"T{index+1:02}"
            points = [dict(joints_deg=[i*2, 0, 90, 0, 0, 0], speed=speed,
                           dwell_ms=dwells[i]) for i in range(count)]
            program = self.program(case, points)
            start = time.perf_counter()
            started = stamp()
            task_id = self.run_program(program, loops)
            task = self.wait(task_id)
            elapsed = time.perf_counter() - start
            self.row(case, "程序调度", "succeeded", task["state"],
                     task["state"] == "succeeded" and task["progress"]["completed_points"] == count*loops,
                     task=task, started_at=started, ended_at=stamp(), elapsed_s=elapsed,
                     points=count, loops=loops, speed=speed, dwell_ms=dwells)

    def controls(self):
        for index, operation in enumerate(["resume", "stop", "cancel", "repeat", "long_pause"]):
            program = self.program(f"C{index+1:02}", [
                dict(joints_deg=[i, 0, 90, 0, 0, 0], dwell_ms=250, speed=5) for i in range(3)])
            task_id = self.run_program(program)
            self.wait(task_id, {"dwelling"})
            path = f"/api/tasks/{task_id}/control"
            responses = []
            responses.append(self.request("POST", path, {"command": "pause"}))
            self.wait(task_id, {"paused"})
            hold = 10 if operation == "long_pause" else 0.3
            time.sleep(hold)
            _, paused = self.request("GET", f"/api/tasks/{task_id}")
            if operation == "repeat":
                responses.append(self.request("POST", path, {"command": "pause"}))
            command = operation if operation in {"stop", "cancel"} else "resume"
            responses.append(self.request("POST", path, {"command": command}))
            task = self.wait(task_id)
            expected = {"stop": "stopped", "cancel": "canceled"}.get(operation, "succeeded")
            after = self.request("POST", path, {"command": "resume"})
            self.row(f"C{index+1:02}", "状态控制", expected, task["state"],
                     task["state"] == expected and paused["state"] == "paused",
                     hold_s=hold, responses=responses, terminal_control=after, task=task)

    def database(self):
        original = self.program("D01", [dict(joints_deg=[0, 0, 90, 0, 0, 0],
                                            hand_action="percent", hand_percent=37)])
        _, loaded = self.request("GET", f'/api/programs/{original["id"]}')
        self.row("D01", "数据库", "重新读取字段一致", loaded, original == loaded)
        points = [dict(joints_deg=[i, 0, 90, 0, 0, 0], hand_percent=i*10) for i in range(5)]
        multi = self.program("D02", points)
        _, loaded = self.request("GET", f'/api/programs/{multi["id"]}')
        self.row("D02", "数据库", "五点顺序和元数据一致", loaded, loaded == multi)
        body = {"name": "D02", "note": "修改后的备注", "points": points[:2],
                "expected_revision": multi["revision"]}
        code, changed = self.request("PUT", f'/api/programs/{multi["id"]}', body)
        self.row("D03", "数据库", "修改成功且修订递增", changed,
                 code == 200 and len(changed["points"]) == 2 and changed["revision"] == 2)
        code, result = self.request("PUT", f'/api/programs/{multi["id"]}', body)
        self.row("D04", "数据库", "拒绝过期修订", result, code == 422)
        code, result = self.request("POST", "/api/programs", {"name": "D02", "points": []})
        self.row("D05", "数据库", "拒绝重名保存", result, code == 422)
        body["expected_revision"] = 2
        body["points"] = [dict(joints_deg=[999, 0, 90, 0, 0, 0])]
        code, result = self.request("PUT", f'/api/programs/{multi["id"]}', body)
        _, retained = self.request("GET", f'/api/programs/{multi["id"]}')
        self.row("D06", "数据库", "非法更新不改变已保存数据", result,
                 code == 422 and retained == changed, before=changed, after=retained)

    def anomalies(self):
        self.idle()
        point = dict(joints_deg=[0, 0, 90, 0, 0, 0])
        program = self.program("E-record", [])
        cases = [("E01", "/api/motion", {}, 422),
                 ("E02", "/api/motion", point | {"joints_deg": [999]*6}, 422),
                 ("E03", f'/api/programs/{program["id"]}/run', {}, 422),
                 ("E04", f'/api/programs/{program["id"]}/record', {}, 422),
                 ("E05", "/api/motion", point | {"speed": 0}, 422),
                 ("E06", "/api/motion", point | {"dwell_ms": 0.5}, 422)]
        for case, path, body, expected in cases:
            code, result = self.request("POST", path, body)
            self.row(case, "异常处理", expected, code, code == expected, error=result)
        self.request("POST", "/api/teach/mode", {"enabled": True})
        code, result = self.request("POST", "/api/motion", point)
        self.row("E07", "异常处理", "示教中拒绝运动", result, code == 422)
        for index in range(3):
            code, recorded = self.request("POST", f'/api/programs/{program["id"]}/record', {})
            self.row(f"S{index+1:02}", "模拟采点", index+1, len(recorded.get("points", [])),
                     code == 200 and len(recorded["points"]) == index+1, saved=recorded)
        self.request("POST", "/api/teach/mode", {"enabled": False})
        code, result = self.request("POST", "/api/motion", point | {"dwell_ms": 2000})
        task_id = result["task_id"]
        self.wait(task_id, {"dwelling"})
        code, result = self.request("POST", "/api/motion", point)
        self.row("E08", "异常处理", "拒绝并发运动", result, code == 422)
        code, result = self.request("POST", "/api/teach/mode", {"enabled": True})
        self.row("E09", "异常处理", "运行中拒绝示教", result, code == 422)
        code, result = self.request("POST", f"/api/tasks/{task_id}/control", {"command": "invalid"})
        self.row("E10", "异常处理", "拒绝非法控制命令", result, code == 422)
        self.request("POST", f"/api/tasks/{task_id}/control", {"command": "cancel"})
        self.wait(task_id)
        self.idle()
        self.request("POST", "/api/motion", point | {"hand_action": "percent", "hand_percent": 37})
        self.idle()
        time.sleep(0.2)
        _, before = self.request("GET", "/api/status")
        self.request("POST", "/api/teach/mode", {"enabled": True})
        _, recorded = self.request("POST", f'/api/programs/{program["id"]}/record', {})
        captured = recorded["points"][-1]
        self.row("S04", "模拟采点手爪字段", "保存当前37%开度", captured,
                 captured["hand_action"] == "percent" and captured["hand_percent"] == before["hand_percent"],
                 status=before)
        self.request("POST", "/api/teach/mode", {"enabled": False})

    def main(self):
        self.request("GET", "/api/health")
        self.request("GET", "/api/status")
        for stage in [self.inputs, self.programs, self.controls, self.database, self.anomalies]:
            try:
                stage()
            except Exception as error:
                self.row(stage.__name__, "采集异常", "完整执行", str(error), False)
                raise
        (self.folder / "summary.json").write_text(json.dumps(self.rows, ensure_ascii=False, indent=2), encoding="utf-8")
        self.raw.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="http://192.168.2.5:8017")
    parser.add_argument("--folder", required=True)
    args = parser.parse_args()
    if not args.base.endswith(":8017"):
        raise SystemExit("采集器只允许访问8017隔离服务")
    Experiment(args.base, args.folder).main()
