"""v1.7.1论文控制台：保留v1.6.2实验流程，同步采集J7只读诊断。"""

import argparse
from datetime import datetime
import hashlib
from pathlib import Path
import threading
import tkinter as tk
from tkinter import ttk
import traceback

from j7_capture import J7Capture
from j7_mode_comparison import SamplingInput
from paper_trial import TrialApp as OriginalTrialApp
from paper_trial_v162 import TrialApp162


VERSION = "1.7.1"
MODE_NAMES = {0: "停止", 1: "位置", 2: "速度", 3: "电流"}


class TrialApp171(TrialApp162):
    def __init__(self, root, folder, capture):
        self.capture = capture
        self.event_lock = threading.RLock()
        self.active_command = None
        self.closing = False
        super().__init__(root, folder)
        root.title(f"论文现场双模态实验 v{VERSION}：J7同步诊断采集")
        root.geometry("1120x900")
        self.capture.context = self.capture_context
        self.capture_status = tk.StringVar(value="J7只读诊断正在采集")
        ttk.Label(root, textvariable=self.capture_status, foreground="#175e8c",
                  wraplength=1080, padding=8).pack(side="bottom", fill="x")
        self.log("j7_capture_started", capture_source=str(capture.source.resolve()),
                 capture_file=str((folder / "j7_samples.jsonl").resolve()),
                 serial_query_policy="沿用v1.6.2，不新增串口查询",
                 current_field_definition="控制器内部输出电流字段，不是外部电流实测",
                 source_hashes={name: hashlib.sha256(Path(__file__).with_name(name).read_bytes()).hexdigest()
                                for name in ("paper_trial_v171.py", "j7_capture.py", "j7_mode_comparison.py",
                                             "stlink_j7_mode_watch.tcl", "paper_trial_v162.py")})
        self.update_capture_view()

    def capture_context(self):
        trial = getattr(self, "trial", None) or {}
        return dict(tool_version=VERSION, trial_id=trial.get("id"),
                    trial_mode=trial.get("mode"), trial_state=trial.get("state"),
                    active_command=self.active_command)

    def refresh_progress(self):
        counts, pending = super().refresh_progress()
        gui, teach = counts["GUI"], counts["TEACH"]
        self.progress.set(
            f"本目录v{VERSION}进度：GUI成功{gui['executed']}组，已评价{gui['reviewed']}组；"
            f"实体示教成功{teach['executed']}组，已评价{teach['reviewed']}组。"
            "动作流程沿用v1.6.2；J7模式、电流和CAN错误独立归档。"
        )
        return counts, pending

    def log(self, event, **values):
        trial = values.get("trial")
        if trial:
            trial["tool_version"] = VERSION
            trial["base_tool_version"] = "1.6.2"
        values["tool_version"] = VERSION
        values["base_tool_version"] = "1.6.2"
        values.setdefault("trial_id", (getattr(self, "trial", None) or {}).get("id"))
        values["j7_diagnostic"] = self.capture.snapshot()
        with self.event_lock:
            OriginalTrialApp.log(self, event, **values)

    def send(self, command, timeout=30):
        if command.startswith("#"):
            return super().send(command, timeout)
        with self.lock:
            self.active_command = dict(command=command, request=self.session.counter + 1)
            self.log("diagnostic_command_start", **self.active_command)
            try:
                result = super().send(command, timeout)
                self.log("diagnostic_command_complete", **self.active_command, terminal=result)
                return result
            except Exception as error:
                self.log("diagnostic_command_error", **self.active_command, error=str(error))
                raise
            finally:
                self.active_command = None

    def update_capture_view(self):
        if self.closing:
            return
        state = self.capture.snapshot()
        sample = state["stlink"]
        if state["stlink_error"]:
            text = "J7诊断采集异常：" + state["stlink_error"] + "；原控制台设备故障检查仍生效。"
        elif sample:
            mode = MODE_NAMES.get(sample["running_mode"], str(sample["running_mode"]))
            text = (f"J7只读采样 {state['stlink_samples']}条 | 模式：{mode} | "
                    f"位置：{sample['position_steps']}步 | 内部输出电流：{sample['output_current_ma']} mA | "
                    f"CAN错误：{sample['errors']} | 锁存：{sample['latch']}")
        else:
            text = "正在等待J7只读采样；采集功能不发送额外串口指令。"
        self.capture_status.set(text)
        self.root.after(500, self.update_capture_view)

def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--folder", type=Path, help="本次独立归档目录，默认按时间创建")
    parser.add_argument("--stlink-log", type=Path, help="复用指定的ST-Link只读采样日志")
    args = parser.parse_args(argv)
    root_path = Path(__file__).resolve().parents[1]
    folder = args.folder or root_path / "测试结果" / f"论文示教同步诊断-{datetime.now():%Y%m%d-%H%M%S-%f}"
    folder.mkdir(parents=True, exist_ok=False)
    monitor = SamplingInput(root_path, folder)
    capture = None
    app = None
    root = None
    try:
        source = monitor.resolve(args.stlink_log)
        capture = J7Capture(source, folder)
        capture.start()
        root = tk.Tk()
        app = TrialApp171(root, folder, capture)
        print("论文示教同步采集窗口已启动：" + str(folder.resolve()), flush=True)
        root.mainloop()
        return 0
    except Exception:
        traceback.print_exc()
        return 1
    finally:
        if app is not None:
            app.closing = True
        try:
            if capture is not None:
                capture.close()
        finally:
            monitor.close()
        if app is not None:
            if app.session.running:
                app.session.close()
            if not app.output.closed:
                app.output.close()
        if root is not None:
            try:
                if root.winfo_exists():
                    root.destroy()
            except tk.TclError:
                pass


if __name__ == "__main__":
    raise SystemExit(main())
