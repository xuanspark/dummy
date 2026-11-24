"""隔离模拟服务的进程故障注入，保留数据库与恢复记录。"""

import argparse
import subprocess
import time

from paper_collect import Experiment


def unit(action, name, signal=None):
    command = ["systemctl", action]
    if signal:
        command.append("--signal=" + signal)
    command.append("t3-paper-" + name + ".service")
    subprocess.run(command, check=True, capture_output=True)


def ready(exp):
    for _ in range(100):
        try:
            _, state = exp.request("GET", "/api/status")
            if state.get("connected"):
                return
        except OSError:
            pass
        time.sleep(0.1)
    raise TimeoutError("隔离服务未就绪")


def motion(exp, dwell=15000):
    exp.idle()
    code, data = exp.request("POST", "/api/motion", {
        "joints_deg": [0, 0, 90, 0, 0, 0], "dwell_ms": dwell,
    })
    if code != 202:
        raise RuntimeError(data)
    exp.wait(data["task_id"], {"dwelling"})
    return data["task_id"]


def main(folder):
    exp = Experiment("http://127.0.0.1:8017", folder)
    _, before = exp.request("GET", "/api/programs")
    unit("restart", "web")
    ready(exp)
    _, after = exp.request("GET", "/api/programs")
    exp.row("D07", "服务重启", "程序列表保留", after, before == after)
    task_id = motion(exp)
    unit("kill", "web", "KILL")
    unit("restart", "manager")
    unit("restart", "web")
    ready(exp)
    task = exp.wait(task_id, {"interrupted"})
    exp.row("D08", "进程异常中断恢复", "interrupted且不自动重放", task["state"],
            task["state"] == "interrupted", task=task)
    task_id = motion(exp)
    started = time.perf_counter()
    unit("kill", "driver", "STOP")
    try:
        task = exp.wait(task_id, timeout=12)
        _, status = exp.request("GET", "/api/status")
        exp.row("E11", "驱动通信中断", "任务中断并锁定待核对", task["state"],
                task["state"] == "interrupted" and status.get("requires_review"),
                elapsed_s=time.perf_counter()-started, task=task, status=status,
                physical_stop_verified=False)
        code, response = exp.request("POST", "/api/motion", {"joints_deg": [0, 0, 90, 0, 0, 0]})
        exp.row("E12", "设备离线", "拒绝新任务", response, code == 422)
    finally:
        unit("kill", "driver", "CONT")
        unit("restart", "driver")
        unit("restart", "manager")
        unit("restart", "web")
        ready(exp)
    unit("kill", "manager", "STOP")
    try:
        started = time.perf_counter()
        code, response = exp.request("POST", "/api/teach/mode", {"enabled": True})
        exp.row("E13", "服务无响应", "503超时反馈", response, code == 503,
                elapsed_s=time.perf_counter()-started)
    finally:
        unit("kill", "manager", "CONT")
        time.sleep(0.3)
        unit("restart", "driver")
        unit("restart", "manager")
        unit("restart", "web")
        ready(exp)
    task_id = motion(exp, 100)
    task = exp.wait(task_id)
    exp.row("E14", "故障恢复", "恢复后新任务完成", task["state"], task["state"] == "succeeded")
    exp.raw.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--folder", required=True)
    main(parser.parse_args().folder)
