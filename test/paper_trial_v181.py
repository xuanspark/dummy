"""v1.8.1现场采集：未采集手爪角度的点不下发手爪动作。"""

import argparse
import hashlib
from pathlib import Path
import time
import tkinter as tk
from tkinter import messagebox, ttk

from paper_trial import REST, TrialApp
from paper_trial_v162 import TrialApp162


VERSION = "1.8.2"


class TrialApp181(TrialApp162):
    optional_hand = True

    def __init__(self, root, folder):
        self.manual_cleanup_authorized = False
        self.display_mode = None
        super().__init__(root, folder)
        root.title(f"论文现场双模态实验 v{VERSION}：手爪按采集点执行")
        root.geometry("1080x880")
        ttk.Button(root, text="单独收尾：闭合手爪并失能（需要确认）",
                   command=self.manual_cleanup).pack(side="bottom", pady=8)
        self.log("optional_hand_policy", missing_target=None,
                 gui_policy="手爪输入留空表示未采集；0°为有效目标",
                 teach_policy="默认不采集手爪；勾选后只影响后续保存的点",
                 cleanup_policy="存在未采集点或未保存点时只回REST并保持使能；闭合失能须单独确认",
                 source_hashes={name: hashlib.sha256(Path(__file__).with_name(name).read_bytes()).hexdigest()
                                for name in ("paper_trial_v181.py", "paper_trial_v162.py",
                                             "paper_trial.py", "paper_history.py")})

    def update_mode_view(self):
        super().update_mode_view()
        mode = self.mode.get()
        if mode == "GUI":
            if self.display_mode != mode:
                self.entries[6].set("")
            self.entry_hint.set("输入J1～J6；手爪角度留空则该点不动作，填写0°表示实际闭合目标，不代表空值。")
        else:
            self.entry_hint.set("停稳后保存六轴姿态。默认不采集手爪；需要回放手爪时先勾选同时采集，再保存该点。")
        self.display_mode = mode

    def refresh_progress(self):
        counts, pending = TrialApp.refresh_progress(self)
        gui, teach = counts["GUI"], counts["TEACH"]
        self.progress.set(
            f"本目录v{VERSION}：GUI成功{gui['executed']}组、已评价{gui['reviewed']}组；"
            f"实体示教成功{teach['executed']}组、已评价{teach['reviewed']}组。"
            "未采集手爪的点只计六轴回放，不计七通道验证。"
        )
        return counts, pending

    def log(self, event, **values):
        trial = values.get("trial")
        if trial:
            trial["tool_version"] = VERSION
            trial["base_tool_version"] = "1.6.2"
        values["tool_version"] = VERSION
        values["base_tool_version"] = "1.6.2"
        TrialApp.log(self, event, **values)

    def send(self, command, timeout=30):
        # 未采集时禁止经组合命令绕过手爪动作限制。
        trial = self.trial
        if command == "!CLOSE" and trial is not None and not self.manual_cleanup_authorized:
            points = trial.get("points", [])
            if not points or any(point[6] is None for point in points):
                raise ValueError("本组存在未采集手爪的点，不能自动闭合；请使用单独收尾并确认")
        return super().send(command, timeout)

    def finish_teach(self):
        if self.trial is None:
            raise ValueError("当前没有需要收尾的实验组")
        points = self.trial.get("points", [])
        if points and all(point[6] is not None for point in points):
            return super().finish_teach()
        trial = self.trial
        started = time.perf_counter()
        trial["cleanup_state"] = "running"
        self.log("cleanup_start", trial_id=trial["id"], target=REST,
                 hand_action="skipped_not_collected", disable_requested=False)
        try:
            self.send("&" + ",".join(str(value) for value in REST) + ",5", timeout=90)
            actual = self.read()
            self.check_pose(actual, REST)
            status = self.read_status()
            if not all(any(token in line for line in status) for token in (
                "STATE:NORMAL", "ENABLED:1", "ACTIVE:0 QUEUE:0", "FAULT:none"
            )):
                raise ValueError("回REST保持状态未通过：需普通状态、仍使能、空队列且无故障")
            trial["cleanup_state"] = "rest_holding"
            self.log("cleanup_verified", trial_id=trial["id"], actual=actual, status=status,
                     hand_action="skipped_not_collected", disabled=False,
                     cleanup_state="rest_holding")
        except Exception as error:
            trial["cleanup_state"] = "failed"
            self.log("cleanup_error", trial_id=trial["id"], error=str(error))
            raise
        finally:
            trial["cleanup_s"] = time.perf_counter() - started

    def manual_cleanup(self):
        if self.running or (self.trial and self.trial["state"] in {"recording", "executing", "failed"}):
            messagebox.showinfo("暂不能收尾", "当前组尚未结束或存在异常，请先核对处理。")
            return
        if not messagebox.askyesno("确认闭合手爪并失能", "此操作会回REST、闭合手爪并整机失能，即使本组未采集手爪。请确认已松手且运动区域无人接触，是否执行？"):
            return

        def finish():
            self.log("manual_cleanup_confirmed", trial_id=(self.trial or {}).get("id"))
            self.manual_cleanup_authorized = True
            try:
                self.send("!CLOSE", timeout=90)
                actual = self.read()
                self.check_pose(actual, REST)
                status = self.read_status()
                if not all(any(token in line for line in status) for token in (
                    "STATE:NORMAL", "ENABLED:0 HOMED:0 ACTIVE:0 QUEUE:0", "FAULT:none"
                )):
                    raise ValueError("单独收尾后未确认REST失能和无故障状态")
                self.log("manual_cleanup_verified", actual=actual, status=status)
                if self.trial:
                    self.trial["manual_cleanup_state"] = "succeeded"
                self.root.after(0, self.message.set, "单独收尾完成：已回REST、闭合手爪并失能。")
            finally:
                self.manual_cleanup_authorized = False

        self.worker(finish)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--folder", type=Path, required=True)
    parser.add_argument("--mode", choices=("GUI", "TEACH"), default="GUI", help="初始采集模式")
    parser.add_argument("--groups", type=int, help="当前模式本次目标组数")
    args = parser.parse_args()
    if args.groups is not None and args.groups < 1:
        parser.error("目标组数必须为正整数")
    args.folder.mkdir(parents=True, exist_ok=True)
    root = tk.Tk()
    app = TrialApp181(root, args.folder)
    app.mode.set(args.mode)
    if args.groups is not None:
        app.group_target.set(args.groups)
    app.refresh_progress()
    app.log("collection_target", mode=args.mode, groups=app.group_target.get())
    root.mainloop()


if __name__ == "__main__":
    main()
