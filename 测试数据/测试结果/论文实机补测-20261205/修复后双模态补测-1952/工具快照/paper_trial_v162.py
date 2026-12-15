"""v1.6.2现场控制台：动作期间读取设备状态，原版控制台及原件保持独立。"""

import argparse
import hashlib
from pathlib import Path
import re
import time
import tkinter as tk

from paper_trial import TrialApp as LegacyTrialApp


VERSION = "1.6.2"
STATUS_INTERVAL = 0.5
MOTION_TIMEOUT = 90
MODE_GOALS = {"GUI": 2, "TEACH": 3}


def device_fault(lines):
    """将设备状态转为现场可读的故障说明，不改变设备状态。"""
    state = next((re.search(r"STATE:(\S+)", line) for line in lines if "STATE:" in line), None)
    fault = next((re.search(r"FAULT:(\S+) NODE:(\d+)", line)
                  for line in lines if line.startswith("FAULT:")), None)
    if not state or not fault:
        return "设备状态反馈不完整，已停止后续指令"
    reason, node = fault.groups()
    if reason != "none":
        description = {"node_safety_latched": "CAN通信安全锁存",
                       "arm_feedback_timeout": "关节反馈超时",
                       "hand_feedback_timeout": "手爪反馈超时"}.get(reason, reason)
        return f"设备故障：节点{node}，{description}；任务尚未正常结束，请先处理设备"
    if state.group(1) == "EMERGENCY_STOP":
        return "设备处于急停，任务尚未正常结束，请先处理设备"
    return None


class TrialApp162(LegacyTrialApp):
    def __init__(self, root, folder):
        self.observed_fault = None
        super().__init__(root, folder, history=folder)
        root.title(f"论文现场双模态实验 v{VERSION}：动作状态实时核验")
        self.practice.set(False)
        self.group_target.set(MODE_GOALS[self.mode.get()])
        self.mode.trace_add("write", lambda *_: self.set_mode_goal())
        self.refresh_progress()
        self.log("tool_started", tool_version=VERSION, base_tool_version="1.6.1",
                 status_interval_s=STATUS_INTERVAL, motion_timeout_s=MOTION_TIMEOUT,
                 history_scope=str(folder), planned_success_groups=MODE_GOALS,
                 source_hashes={path.name: hashlib.sha256(path.read_bytes()).hexdigest()
                                for path in [Path(__file__)] + [Path(__file__).with_name(name)
                                for name in ("paper_trial.py", "live_session.py", "paper_history.py")]})

    def set_mode_goal(self):
        if not self.running:
            self.group_target.set(MODE_GOALS[self.mode.get()])
            self.refresh_progress()

    def refresh_progress(self):
        counts, pending = super().refresh_progress()
        gui, teach = counts["GUI"], counts["TEACH"]
        self.progress.set(
            f"本目录v{VERSION}进度：GUI成功{gui['executed']}组，已评价{gui['reviewed']}组；"
            f"实体示教成功{teach['executed']}组，已评价{teach['reviewed']}组。"
            "v1.6.1原件单独保留，不改写为本版本数据。"
        )
        return counts, pending

    def log(self, event, **values):
        trial = values.get("trial")
        if trial:
            trial["tool_version"] = VERSION
            trial["base_tool_version"] = "1.6.1"
        values.setdefault("tool_version", VERSION)
        super().log(event, **values)

    def read_status(self):
        lines = super().read_status()
        failure = device_fault(lines)
        if failure and failure != self.observed_fault:
            self.log("device_fault_observed", description=failure, status=lines)
            self.root.after(0, self.message.set, failure)
        self.observed_fault = failure
        return lines

    def query_during_action(self, command, timeout=5):
        request = self.session.send(command)
        terminal = self.session.wait(request, timeout)
        if " Error:" in terminal:
            raise RuntimeError(terminal)
        return terminal, list(self.session.items[request]["lines"])

    def refresh_action_position(self, status):
        terminal, _ = self.query_during_action("#GETJPOS")
        tokens = terminal.split()
        hand = next((re.search(r"angle=([-+]?\d+(?:\.\d+)?)", line)
                     for line in status if line.startswith("HD[7]")), None)
        if len(tokens) < 8 or not hand:
            raise ValueError("动作期间的位置反馈不完整，已停止后续指令")
        self.feedback = [float(value) for value in tokens[2:8]] + [float(hand.group(1))]
        self.root.after(0, self.position.set, "当前位置：" + "  ".join(
            f"J{index + 1} {value:.2f}°" for index, value in enumerate(self.feedback)))

    def send(self, command, timeout=30):
        if command.startswith("#"):
            return super().send(command, timeout)
        label = "六轴运动" if command.startswith("&") else command.split()[0]
        if command.startswith("&") or command.split()[0] in {"!START", "!HOME", "!CLOSE"}:
            timeout = max(timeout, MOTION_TIMEOUT)
        with self.lock:
            request = self.session.send(command)
            started = time.monotonic()
            next_status = started
            while True:
                if self.session.terminal(request) is not None:
                    result = self.session.wait(request, 1)
                    if " Error:" in result:
                        raise RuntimeError(result)
                    return result
                now = time.monotonic()
                if now - started >= timeout:
                    self.session.record("等待超时", str(request))
                    self.log("action_timeout", request=request, command=command, timeout_s=timeout,
                             automatic_resume=False, automatic_retry=False)
                    raise TimeoutError(f"{label}在{timeout:g}秒内未返回终态；已停止后续发送，未自动恢复或重发")
                if now >= next_status:
                    _, status = self.query_during_action("#STATUS")
                    failure = device_fault(status)
                    self.log("action_status", request=request, command=command,
                             elapsed_s=time.monotonic() - started, status=status)
                    if failure:
                        self.log("action_fault", request=request, command=command, status=status,
                                 automatic_resume=False, automatic_retry=False)
                        raise RuntimeError(failure)
                    self.refresh_action_position(status)
                    self.root.after(0, self.message.set,
                                    f"正在执行{label}，已用{time.monotonic() - started:.1f}秒；设备状态持续核验中")
                    next_status = time.monotonic() + STATUS_INTERVAL
                time.sleep(0.02)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--folder", type=Path, required=True)
    args = parser.parse_args()
    args.folder.mkdir(parents=True, exist_ok=True)
    root = tk.Tk()
    TrialApp162(root, args.folder)
    root.mainloop()


if __name__ == "__main__":
    main()
