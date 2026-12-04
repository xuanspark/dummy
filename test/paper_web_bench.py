"""真实串口服务的只读HTTP及输入拦截验收，保留独立测试库。"""

import argparse
from datetime import datetime
import json
from pathlib import Path
import time
import urllib.error
import urllib.request


def main(base, folder):
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    with (folder / "http.jsonl").open("x", encoding="utf-8", buffering=1) as output:
        def call(method, path, body=None, case=None):
            started = time.perf_counter_ns()
            request = urllib.request.Request(base + path, method=method,
                data=None if body is None else json.dumps(body).encode("utf-8"),
                headers={"Content-Type": "application/json"})
            try:
                response = urllib.request.urlopen(request, timeout=10)
            except urllib.error.HTTPError as error:
                response = error
            data = json.loads(response.read())
            row = {"at": datetime.now().astimezone().isoformat(), "case": case, "method": method,
                   "path": path, "request": body, "status": response.code, "response": data,
                   "elapsed_ms": (time.perf_counter_ns() - started) / 1e6}
            output.write(json.dumps(row, ensure_ascii=False) + "\n")
            return row

        call("GET", "/api/health", case="health")
        connected = call("POST", "/api/device/connect", {"port": "COM3", "baudrate": 115200}, "connect_readonly")
        if connected["status"] != 200:
            raise RuntimeError("只读连接失败")
        try:
            for number in range(200):
                path = ("/api/status", "/api/health", "/api/programs", "/api/settings")[number % 4]
                call("GET", path, case=f"B09_{number + 1:03}")
            invalid = ["!HD_POS 101", "!HD_POS -1", "!HD_POS NaN", "!HD_POS Infinity", "!HD_POS",
                       "!HD_I abc", "#SETLIMIT 0 SPEED 1", "#SETLIMIT 8 SPEED 1", "#CMDMODE 5",
                       "#SETLIMIT 1 SPEED 31", "#SETLIMIT 1 CURRENT -1", "#STATUS extra", "#STATUS\n!HOME"]
            for number, command in enumerate(invalid, 1):
                before = call("GET", "/api/device/logs", case=f"D02_before_{number}")
                result = call("POST", "/api/device/command", {"command": command, "confirmed": True}, f"D02_{number}")
                after = call("GET", f'/api/device/logs?after={before["response"]["cursor"]}', case=f"D02_after_{number}")
                unexpected = [entry for entry in after["response"]["entries"] if entry["direction"] == "tx"
                              and not entry["text"].split(" ", 1)[-1].startswith(("#STATUS", "#GETJPOS"))]
                if result["status"] != 422 or unexpected:
                    raise RuntimeError("非法输入拦截结果不符合预期")
            point = {"joints_deg": [0, 0, 90, 0, 0, 0], "speed": 5,
                     "hand_action": "percent", "hand_percent": 50, "dwell_ms": 0}
            for count in (1, 3, 5):
                row = call("POST", "/api/programs", {"name": f"论文补测{count}点保存验证", "points": [point] * count},
                           f"B11_save_{count}")
                if row["status"] != 201 or len(row["response"]["points"]) != count:
                    raise RuntimeError("程序保存结果不符合预期")
                call("GET", f'/api/programs/{row["response"]["id"]}', case=f"B11_readback_{count}")
            call("GET", "/api/status", case="final_status")
        finally:
            call("POST", "/api/device/disconnect", case="disconnect_readonly")
    print("只读HTTP测试与非法输入拦截完成，未请求运动", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="http://127.0.0.1:8027")
    parser.add_argument("--folder", required=True)
    args = parser.parse_args()
    main(args.base, args.folder)
