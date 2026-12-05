"""调用原现场控制台的真实采点与取消流程，逐步等待现场配合。"""

import argparse
from datetime import datetime
import json
from pathlib import Path
import sys
import threading
import tkinter as tk

from paper_trial import HOME, REST, TrialApp


VERSION = "1.0.0"


class CancelApp(TrialApp):
    def log(self, event, **values):
        super().log(event, record_kind="recording_cancel_function_test", **values)


def main():
    parser = argparse.ArgumentParser(description="实体示教录入中取消专项")
    parser.add_argument("--folder", type=Path, required=True)
    args = parser.parse_args()
    args.folder.mkdir(parents=True, exist_ok=False)
    root = tk.Tk()
    app = CancelApp(root, args.folder)
    actions = (args.folder / "operator_actions.jsonl").open("x", encoding="utf-8", buffering=1)
    report_lock = threading.RLock()

    def report(event, **fields):
        row = {"at": datetime.now().astimezone().isoformat(), "event": event, **fields}
        with report_lock:
            actions.write(json.dumps(row, ensure_ascii=False) + "\n")
            print(json.dumps(row, ensure_ascii=False), flush=True)

    def prepare():
        status = app.read_status()
        text = " ".join(status)
        if "FAULT:none" not in text or "ACTIVE:0 QUEUE:0" not in text:
            raise RuntimeError("存在故障或残留任务，不能自动准备")
        if "STATE:EMERGENCY_STOP" in text:
            actual = app.read()
            app.check_pose(actual, REST)
            if "ENABLED:0" not in text:
                raise RuntimeError("仅允许在REST失能空队列状态下显式恢复")
            app.send("!RESUME")
            status = app.read_status()
            text = " ".join(status)
        if "STATE:NORMAL" not in text:
            raise RuntimeError("设备不是普通状态")
        if "ENABLED:0" in text:
            app.send("!START", timeout=90)
        app.send("!HOME", timeout=90)
        app.send("!HD_O", timeout=30)
        app.send("!HD_POS 50", timeout=30)
        actual = app.read()
        app.check_pose(actual, HOME)
        status = app.read_status()
        if "ENABLED:1 HOMED:1 ACTIVE:0 QUEUE:0" not in " ".join(status):
            raise RuntimeError("HOME准备后的状态未通过")
        app.log("prepared", actual=actual, status=status)
        report("prepared", actual=actual, status=status)

    def verify():
        trial = app.trial
        if not trial or trial.get("state") != "cancelled" or trial.get("cleanup_state") != "succeeded":
            raise RuntimeError("取消及收尾尚未成功完成")
        history = [json.loads(line) for line in (args.folder / "trials.jsonl").read_text(encoding="utf-8").splitlines() if line.strip()]
        points = [row for row in history if row["event"] == "point" and row.get("trial_id") == trial["id"]]
        executions = [row for row in history if row["event"] == "execute_point" and row.get("trial_id") == trial["id"]]
        actual = app.read()
        app.check_pose(actual, REST)
        status = app.read_status()
        text = " ".join(status)
        passed = bool(points) and not executions and "STATE:NORMAL" in text and "ENABLED:0 HOMED:0 ACTIVE:0 QUEUE:0" in text and "FAULT:none" in text
        result = {"trial_id": trial["id"], "point_records": len(points), "retained_points": len(trial["points"]), "execute_point_records": len(executions), "actual": actual, "status": status, "passed": passed}
        if not passed:
            raise RuntimeError("取消后的点位留存或设备状态未通过核验")
        destination = args.folder / "取消核验.json"
        with destination.open("x", encoding="utf-8") as stream:
            json.dump(result, stream, ensure_ascii=False, indent=2)
        report("cancel_verified", **result)

    def dispatch(operation):
        try:
            name = operation.get("action")
            report("requested", request=operation)
            if name == "status":
                report("status", busy=app.running, polling=app.polling, trial=app.trial, feedback=app.feedback)
            elif name == "prepare":
                if app.trial and app.trial.get("state") not in {"cancelled", "succeeded"}:
                    raise RuntimeError("当前试次未结束")
                app.worker(prepare)
            elif name == "start":
                if operation.get("held") is not True:
                    raise RuntimeError("需要现场新确认已扶稳")
                app.mode.set("TEACH")
                app.practice.set(False)
                app.group_target.set(1)
                app.point_target.set(3)
                app.ready.set(True)
                app.start()
            elif name == "record":
                app.record()
            elif name == "cancel":
                if operation.get("released") is not True:
                    raise RuntimeError("需要现场新确认已放稳并松手")
                app.released.set(True)
                app.cancel()
            elif name == "verify":
                app.worker(verify)
            elif name == "cleanup":
                def cleanup():
                    app.send("!CLOSE", timeout=90)
                    actual = app.read()
                    app.check_pose(actual, REST)
                    status = app.read_status()
                    text = " ".join(status)
                    if "STATE:NORMAL" not in text or "ENABLED:0 HOMED:0 ACTIVE:0 QUEUE:0" not in text or "FAULT:none" not in text:
                        raise RuntimeError("最终REST失能状态未通过")
                    report("final_rest", actual=actual, status=status, passed=True)
                app.worker(cleanup)
            elif name == "close":
                if app.running or app.polling:
                    report("close_waiting", busy=app.running, polling=app.polling)
                else:
                    app.close()
            else:
                raise ValueError("未知操作")
        except Exception as error:
            report("request_rejected", error=str(error), request=operation)

    def receive():
        for line in sys.stdin:
            if line.strip():
                try:
                    operation = json.loads(line)
                except ValueError as error:
                    report("invalid_input", error=str(error))
                    continue
                root.after(0, dispatch, operation)

    threading.Thread(target=receive, daemon=True).start()
    report("ready", version=VERSION, controller_version="1.6.1", automatic_motion=False)
    try:
        root.mainloop()
    finally:
        actions.close()


if __name__ == "__main__":
    main()
