"""只读汇总本轮人工追加试次，未完成、失败和取消均保留。"""

import csv
from bisect import bisect_right
from datetime import datetime
import hashlib
import json
from pathlib import Path
import re
import shutil


BUNDLE = Path(__file__).resolve().parent
ROOT = BUNDLE.parents[2]
SESSION = BUNDLE.parent / "双模态追加实测-1653"
OUTPUT = BUNDLE / "新版追加正式数据"


def events(path):
    content = path.read_text(encoding="utf-8-sig")
    rows = []
    for index, line in enumerate(content.splitlines()):
        if not line.strip():
            continue
        try:
            rows.append(json.loads(line))
        except json.JSONDecodeError:
            if index == len(content.splitlines()) - 1 and not content.endswith("\n"):
                break
            raise
    return rows


def write_csv(path, fields, rows):
    with path.open("w", encoding="utf-8-sig", newline="") as stream:
        writer = csv.DictWriter(stream, fields, lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)


def main():
    OUTPUT.mkdir(exist_ok=True)
    source = SESSION / "trials.jsonl"
    records = events(source)
    calibrations = []
    serial_log = SESSION / "serial/串口原始日志.txt"
    for line in serial_log.read_text(encoding="utf-8-sig").splitlines():
        match = re.search(r"Status OK.*CLOSED:([-\d.]+) OPENED:([-\d.]+)", line)
        if match:
            calibrations.append((line.split()[0], float(match[1]), float(match[2])))
    calibration_times = [item[0] for item in calibrations]
    attempts, feedback, reviews, errors = {}, {}, {}, []
    for event in records:
        name = event["event"]
        if name in {"start", "result", "cancelled"} and event.get("trial"):
            trial = dict(event["trial"])
            attempts[trial["id"]] = trial
        elif name == "point":
            trial = attempts.get(event["trial_id"])
            if trial:
                trial["saved_points"] = event["index"] + 1
        elif name == "execute_point":
            feedback.setdefault(event["trial_id"], []).append(event)
        elif name == "review":
            reviews[event["trial_id"]] = event
        elif name == "error":
            errors.append(event)
            if event.get("trial"):
                trial = dict(event["trial"])
                attempts[trial["id"]] = trial
    trial_rows, point_rows = [], []
    for identifier, trial in attempts.items():
        steps = feedback.get(identifier, [])
        expected = [(loop, index) for loop in range(1, trial.get("loops", 2) + 1)
                    for index in range(trial.get("point_count", 3))]
        complete = [(step["loop"], step["index"]) for step in steps] == expected
        numeric_valid = bool(steps)
        for step in steps:
            target, actual = step["target"], step["actual"]
            joints_error = max(abs(a - b) for a, b in zip(target[:6], actual[:6]))
            hand_error = abs(target[6] - actual[6])
            numeric_valid &= (len(target) == len(actual) == 7 and joints_error <= 0.5
                              and hand_error <= step["hand_tolerance_deg"])
            point = {"trial_id": str(identifier), "模式": trial["mode"], "轮次": step["loop"],
                     "点号": step["index"] + 1, "时间": step["timestamp"]}
            calibration_index = bisect_right(calibration_times, step["timestamp"]) - 1
            calibration = calibrations[calibration_index] if calibration_index >= 0 else None
            point["闭合标定端_度"] = calibration[1] if calibration else ""
            point["张开标定端_度"] = calibration[2] if calibration else ""
            for index in range(7):
                point[f"J{index + 1}目标_度"] = target[index]
                point[f"J{index + 1}反馈_度"] = actual[index]
            point.update({"关节最大回读误差_度": round(joints_error, 6), "手爪误差_度": round(hand_error, 6),
                          "手爪阈值_度": step["hand_tolerance_deg"], "手爪百分比指令": step["hand_percent_target"]})
            point_rows.append(point)
        passed = (trial.get("practice") is False and trial.get("tool_version") == "1.6.1"
                  and trial["state"] == "succeeded" and complete and numeric_valid)
        review = reviews.get(identifier, {})
        trial_rows.append({"session_id": SESSION.name, "trial_id": str(identifier), "模式": trial["mode"],
                           "控制台版本": trial.get("tool_version", ""), "正式组": trial.get("practice") is False,
                           "开始时间": trial["started_at"], "状态": trial["state"],
                           "点数": trial.get("point_count", 3), "循环数": trial.get("loops", 2),
                           "速度内部参数": trial.get("speed", ""), "停留_毫秒": trial.get("dwell_ms", ""),
                           "有效反馈数": len(steps), "回放核验通过": passed,
                           "录入耗时_秒": trial.get("entry_s", ""), "执行耗时_秒": trial.get("execution_s", ""),
                           "录入加执行_秒": trial.get("total_s", ""), "收尾耗时_秒": trial.get("cleanup_s", ""),
                           "会话总耗时_秒": trial.get("session_total_s", ""),
                           "错误次数": trial.get("errors", 0), "修改次数": trial.get("modifications", 0),
                           "评价": review.get("review", ""), "评价时间": review.get("timestamp", ""),
                           "原件": str(source.relative_to(ROOT)).replace("\\", "/")})
    fields = ["session_id", "trial_id", "模式", "控制台版本", "正式组", "开始时间", "状态", "点数", "循环数",
              "速度内部参数", "停留_毫秒", "有效反馈数", "回放核验通过", "录入耗时_秒", "执行耗时_秒",
              "录入加执行_秒", "收尾耗时_秒", "会话总耗时_秒", "错误次数", "修改次数", "评价", "评价时间", "原件"]
    point_fields = ["trial_id", "模式", "轮次", "点号", "时间", "闭合标定端_度", "张开标定端_度"] + [
        field for index in range(1, 8) for field in (f"J{index}目标_度", f"J{index}反馈_度")
    ] + ["关节最大回读误差_度", "手爪误差_度", "手爪阈值_度", "手爪百分比指令"]
    write_csv(OUTPUT / "追加正式试次.csv", fields, trial_rows)
    write_csv(OUTPUT / "追加七通道反馈.csv", point_fields, point_rows)
    counts = {}
    for mode in ("GUI", "TEACH"):
        rows = [row for row in trial_rows if row["模式"] == mode and row["正式组"]]
        success = [row for row in rows if row["回放核验通过"]]
        counts[mode] = {"正式尝试": len(rows), "成功": len(success),
                        "已评价成功": sum(bool(row["评价"].strip()) for row in success),
                        "未完成或其他终态": len(rows) - len(success),
                        "历史成功": 2, "合计成功": 2 + len(success)}
    sources = [source, serial_log, SESSION / "serial/transactions.jsonl"]
    snapshot = OUTPUT / "工具快照"
    snapshot.mkdir(exist_ok=True)
    for name in ("paper_trial.py", "live_session.py", "paper_history.py"):
        original = ROOT / "test" / name
        archived = snapshot / name
        if archived.exists() and original.read_bytes() != archived.read_bytes():
            raise ValueError("工具快照与当前工具不同，停止，不覆盖既有版本")
        if not archived.exists():
            shutil.copy2(original, archived)
        sources.extend([original, archived])
    summary = {"汇总时间": datetime.now().astimezone().isoformat(), "session_id": SESSION.name,
               "统计": counts, "逐点反馈数": len(point_rows), "错误事件数": len(errors),
               "原件与工具": [{"路径": str(path.relative_to(ROOT)).replace("\\", "/"),
                                 "SHA256": hashlib.sha256(path.read_bytes()).hexdigest()} for path in sources],
               "各追加三组含评价已齐": all(count["成功"] >= 3 and count["已评价成功"] >= 3 for count in counts.values()),
               "范围": "各模式独立功能验证及实际耗时，不作同任务效率配对"}
    (OUTPUT / "追加统计.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
