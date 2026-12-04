"""隔离数据库的网关实际重启验证，不连接设备、不创建运动任务。"""

from datetime import datetime
import json
import os
from pathlib import Path
import subprocess
import sys
import time
import urllib.request


ROOT = Path(__file__).resolve().parents[1]
FOLDER = ROOT / "测试结果/论文实机补测-20261204/web_serial"
BASE = "http://127.0.0.1:8027"


def request(path, method="GET", values=None):
    operation = urllib.request.Request(BASE + path, method=method,
        data=None if values is None else json.dumps(values).encode("utf-8"),
        headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(operation, timeout=3) as response:
        return json.loads(response.read())


def main():
    environment = dict(os.environ, TEACH_RUNTIME="serial", TEACH_DB_PATH=str(FOLDER / "teach.db"), PYTHONIOENCODING="utf-8")
    baseline = None
    with (FOLDER / "restart_cases.jsonl").open("x", encoding="utf-8", buffering=1) as output:
        for number in range(1, 4):
            with (FOLDER / f"restart_{number}.log").open("w", encoding="utf-8") as log:
                started = time.perf_counter()
                process = subprocess.Popen([sys.executable, "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8027", "--workers", "1"],
                    cwd=ROOT / "host-pc/backend", env=environment, stdout=log, stderr=subprocess.STDOUT)
                try:
                    deadline = time.monotonic() + 12
                    while True:
                        try:
                            health = request("/api/health")
                            break
                        except Exception:
                            if time.monotonic() > deadline or process.poll() is not None:
                                raise RuntimeError("网关启动失败")
                            time.sleep(.1)
                    programs = request("/api/programs")
                    settings = request("/api/settings")
                    status = request("/api/status")
                    if baseline is None:
                        baseline = {"programs": programs, "settings": settings}
                    passed = baseline == {"programs": programs, "settings": settings} and not status["connected"] and not status["enabled"] and status["status_age_ms"] is None
                    row = {"at": datetime.now().astimezone().isoformat(), "case": "B12", "iteration": number,
                           "startup_s": time.perf_counter() - started, "health": health, "programs": programs,
                           "settings": settings, "status": status, "passed": passed,
                           "scope": "实际重启隔离串口网关；历史程序和配置保持，设备连接不自动恢复，不表示重新实测机械姿态"}
                    output.write(json.dumps(row, ensure_ascii=False) + "\n")
                    print(f"B12 {number}: {passed}", flush=True)
                    if not passed:
                        raise RuntimeError("重启后数据与连接失效检查失败")
                finally:
                    process.terminate()
                    try:
                        process.wait(timeout=6)
                    except subprocess.TimeoutExpired:
                        process.kill()
                        process.wait()


if __name__ == "__main__":
    main()
