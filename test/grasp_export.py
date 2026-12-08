"""导出三十轮带物抓取实测及异常记录；不连接设备或发送运动。"""

import csv
from datetime import datetime
import hashlib
import json
from pathlib import Path
import re
import shutil
import statistics
import subprocess

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter


ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / "测试结果" / "论文实机补测-20261204"
TARGET = BASE / "三十轮抓取实测"
SOURCE = ROOT / "test" / "practice_20261204_retry"
POINT = [0, 7.31, 85.47, 0, 18.72, -0.01]


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def save_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main():
    TARGET.mkdir(exist_ok=False)
    raw = TARGET / "原始证据"
    raw.mkdir()
    for name in ("transactions.jsonl", "串口原始日志.txt"):
        shutil.copy2(SOURCE / name, raw / name)
    shutil.copytree(ROOT / "test" / "grasp_batch_20261204", raw / "续测逐轮原件")
    first_path = BASE / "session_2246_grasp_teach" / "带物搬运实测记录.json"
    shutil.copy2(first_path, raw / "首轮实测原件.json")
    for name in ("transactions.jsonl", "串口原始日志.txt"):
        shutil.copy2(BASE / "session_2246_grasp_teach" / name, raw / ("早期示教_" + name))
    records = [json.loads(line) for line in (raw / "transactions.jsonl").read_text(encoding="utf-8").splitlines() if line.strip()]
    by_id = {row["request"]: row for row in records}
    assert len(by_id) == len(records), "事务编号重复"
    times = {}
    for line in (raw / "串口原始日志.txt").read_text(encoding="utf-8").splitlines():
        match = re.match(r"(\S+) (TX T:|RX R:)(\d+) ", line)
        if match:
            stamp, direction, request = match.groups()
            item = times.setdefault(int(request), {})
            if direction == "TX T:":
                item["start"] = stamp
            else:
                item["end"] = stamp

    confirmation = {
        "confirmation_id": "GRASP-BATCH-02-30-OPERATOR",
        "scope_cycles": list(range(2, 31)),
        "question": "请确认刚新增的第2～30轮实物结果，尤其第28轮：是否都夹起并放稳，没有意外滑落？若有异常，请填写轮号和现象。",
        "answer": "全部夹起并放稳，无意外滑落",
        "confirmation_kind": "整批现场确认",
        "operator_message_timestamp": None,
        "exported_at": datetime.now().astimezone().isoformat(),
        "release_observation": "操作者另已确认每轮完全释放到独立支撑面，再重新夹起",
        "note": "整批确认覆盖第2～30轮；不生成逐轮独立确认时间或主观评价。首轮采用原始分阶段确认。",
    }
    save_json(TARGET / "现场整批确认.json", confirmation)
    cycles = [read_json(raw / "续测逐轮原件" / f"cycle_{i:02d}.json") for i in range(2, 31)]
    for cycle in cycles:
        assert cycle["device_cycle_completed"] and len(cycle["details"]) == 8
        expected = (96398086 + (cycle["cycle_index"] - 2) * 24) if cycle["cycle_index"] <= 10 else (96398310 + (cycle["cycle_index"] - 11) * 24)
        assert cycle["first_request"] == expected and cycle["last_request"] == expected + 23
        for detail in cycle["details"]:
            action = by_id[detail["action_request"]]
            assert action["command"] == detail["command"] and " OK STATE:NORMAL" in action["terminal"]
            assert by_id[detail["status_request"]]["command"] == "#STATUS"
            assert by_id[detail["position_request"]]["command"] == "#GETJPOS"
        cycle.update(physical_success=True, physical_confirmation_pending=False, physical_confirmation_id=confirmation["confirmation_id"])

    # 首轮存在人工分阶段等待，按原事务取反馈，不拼造连续周期。
    requests = [96398051, 96398055, 96398060, 96398063, 96398068, 96398070, 96398074, 96398079]
    details = []
    for index, request in enumerate(requests):
        limit = requests[index + 1] if index < 7 else 96398082
        action = by_id[request]
        later = [row for row in records if request < row["request"] < limit]
        status = next(row for row in later if row["command"] == "#STATUS")
        position = next((row for row in later if row["command"] == "#GETJPOS"), None)
        hand_match = re.search(r"HD\[7\].*?angle=([-\d.]+)", "\n".join(status["lines"]))
        if hand_match is None:
            raise ValueError("原始状态记录缺少节点7角度，不能生成抓取报告")
        hand = float(hand_match.group(1))
        command = action["command"]
        target = [float(value) for value in command[1:].split(",")[:6]] if command.startswith("&") else POINT
        actual = [float(value) for value in position["terminal"].split()[2:8]] if position else None
        hand_target = -40.8198 if index < 7 else -194.38
        details.append({"stage_index": index + 1, "command": command, "action_request": request,
                        "status_request": status["request"], "position_request": position["request"] if position else None,
                        "elapsed_s": action["elapsed"], "target_joints_deg": target,
                        "actual_joints_deg": actual, "joint_errors_deg": [round(abs(a-b), 5) for a,b in zip(target, actual)] if actual else None,
                        "hand_target_raw_deg": hand_target, "hand_actual_raw_deg": hand,
                        "hand_error_deg": round(abs(hand-hand_target), 5), "closed_deg": 0, "opened_deg": -194.38})
    first = {"cycle_index": 1, "grip_mode": "position_21_percent", "device_cycle_completed": True,
             "physical_success": True, "physical_confirmation_pending": False,
             "physical_confirmation_id": "首轮实测原件.json中的分阶段现场确认", "details": details,
             "action_elapsed_sum_s": round(sum(item["elapsed_s"] for item in details), 6),
             "joint_max_error_deg": max(max(item["joint_errors_deg"]) for item in details if item["joint_errors_deg"]),
             "hand_max_error_deg": max(item["hand_error_deg"] for item in details),
             "first_request": requests[0], "last_request": 96398081,
             "note": "首轮有人工等待；P01返回P02后的独立逻辑位置查询缺失，保留空值，原始节点状态仍可复核。"}
    cycles.insert(0, first)
    for cycle in cycles:
        cycle["started_at"] = times[cycle["first_request"]]["start"]
        cycle["last_feedback_at"] = times[cycle["last_request"]]["end"]
        cycle["wall_elapsed_s"] = round((datetime.fromisoformat(cycle["last_feedback_at"]) - datetime.fromisoformat(cycle["started_at"])).total_seconds(), 3)

    failure = by_id[96398302]
    assert "hand_not_arrived" in failure["terminal"]
    recovery = [by_id[key] for key in range(96398303, 96398310)]
    save_json(TARGET / "夹持超时及恢复.json", {"attempt": failure, "times": times[96398302],
              "transport_executed_in_failed_attempt": False, "operator_confirmation": "正常夹笔、无卡阻、手已离开",
              "recovery": recovery, "retest_cycle": 11, "mode_change": "从21%位置夹持改为电流接触夹持!HD_C"})
    final_status = by_id[96398797]
    final_position = by_id[96398798]
    final_text = "\n".join(final_status["lines"])
    assert "ENABLED:0 HOMED:0 ACTIVE:0 QUEUE:0" in final_text and "FAULT:none" in final_text
    rest = [float(value) for value in final_position["terminal"].split()[2:8]]
    assert max(abs(a-b) for a,b in zip(rest, [0,-75,180,0,0,0])) <= .5
    cleanup = {"command": by_id[96398796], "status": final_status, "position": final_position,
               "recorded_at": times[96398798]["end"], "rest_verified": True, "disabled_verified": True,
               "hand_actual_raw_deg": -30.89, "hand_closed_endpoint_verified": False,
               "note": "闭合指令已执行；最终角度未到0°标定端，不以闭合指令成功替代空载端点确认。"}
    save_json(TARGET / "最终REST失能状态.json", cleanup)
    save_json(TARGET / "三十轮完整记录.json", cycles)

    book = Workbook()
    if book.active is not None:
        book.remove(book.active)

    def table(name, headers, rows):
        rows = [[json.dumps(value, ensure_ascii=False) if isinstance(value, (list, dict)) else value for value in row] for row in rows]
        with (TARGET / (name + ".csv")).open("w", encoding="utf-8-sig", newline="") as output:
            writer = csv.writer(output)
            writer.writerow(headers)
            writer.writerows(rows)
        sheet = book.create_sheet(name)
        sheet.append(headers)
        for row in rows:
            sheet.append(row)
        sheet.freeze_panes = "A2"
        sheet.auto_filter.ref = sheet.dimensions
        for cell in sheet[1]:
            cell.font = Font(color="FFFFFF", bold=True)
            cell.fill = PatternFill("solid", fgColor="244A65")
        for col in range(1, len(headers)+1):
            sheet.column_dimensions[get_column_letter(col)].width = min(48, max(16, len(headers[col-1])*2))

    table("逐轮结果", ["轮号", "夹持模式", "完整完成", "现场物理成功", "确认依据", "首事务", "末事务", "开始时间", "末反馈时间", "动作事务耗时合计秒", "轮次墙钟时长秒", "六轴最大回读误差度", "手爪误差度", "夹持角度最大变化度", "手爪误差范围"],
          [[c["cycle_index"], "电流接触夹持" if c.get("grip_mode") == "current_contact" else "21%位置夹持", c["device_cycle_completed"], c["physical_success"], c["physical_confirmation_id"], c["first_request"], c["last_request"], c["started_at"], c["last_feedback_at"], c["action_elapsed_sum_s"], c["wall_elapsed_s"], c["joint_max_error_deg"], c["hand_max_error_deg"], c.get("hand_hold_max_drift_deg"), "仅张开端点" if c.get("grip_mode") == "current_contact" else "夹持目标及张开端点"] for c in cycles])
    feedback = []
    for cycle in cycles:
        for detail in cycle["details"]:
            target = detail["target_joints_deg"]
            actual = detail["actual_joints_deg"] or [None]*6
            errors = detail["joint_errors_deg"] or [None]*6
            feedback.append([cycle["cycle_index"], detail["stage_index"], detail["command"], detail["action_request"], detail["status_request"], detail["position_request"], *target, *actual, *errors, detail["hand_target_raw_deg"], detail["hand_actual_raw_deg"], detail["hand_error_deg"], detail.get("hand_hold_drift_deg"), detail["elapsed_s"], times[detail["action_request"]]["start"], times[detail["action_request"]]["end"]])
    table("逐阶段七通道反馈", ["轮号", "阶段", "指令", "动作事务", "状态事务", "位置事务"] + [f"J{i}目标度" for i in range(1,7)] + [f"J{i}反馈度" for i in range(1,7)] + [f"J{i}误差度" for i in range(1,7)] + ["手爪目标原始角度", "手爪反馈原始角度", "手爪目标误差度", "夹持角度变化度", "动作耗时秒", "指令发送时间", "指令完成时间"], feedback)
    mode_stats = []
    for label, subset in (("21%位置夹持", cycles[:10]), ("电流接触夹持", cycles[10:])):
        durations = [item["action_elapsed_sum_s"] for item in subset]
        mode_stats.append([label, len(subset), round(statistics.mean(durations),6), min(durations), max(durations), max(c["joint_max_error_deg"] for c in subset), max(c["hand_max_error_deg"] for c in subset)])
    table("分模式统计", ["模式", "完整轮数", "动作事务耗时合计均值秒", "最小秒", "最大秒", "六轴最大回读误差度", "手爪最大误差度"], mode_stats)
    table("异常及收尾", ["项目", "事务", "结果", "说明"], [
        ["第11次夹持尝试超时", 96398302, failure["terminal"], "失败保留，未执行六轴搬运；第11轮另行重测"],
        ["显式恢复", 96398305, by_id[96398305]["terminal"], "操作者已确认无卡阻、手已离开"],
        ["恢复后张开", 96398307, by_id[96398307]["terminal"], "后续使用电流接触夹持"],
        ["第28轮夹持角度变化", 96398310+(28-11)*24, "3.84°", "保留原值；操作者整批确认无意外滑落"],
        ["回REST失能", 96398796, by_id[96398796]["terminal"], "最终NORMAL、失能、空队列、无故障"],
        ["收尾手爪角度", 96398797, "−30.89°", "未确认闭合标定端0°；原值保留"],
        ["早期掉笔观察", 96395624, "原始首轮记录中保留", "独立早期尝试，未混入本批完整30轮"]])
    table("现场确认", ["范围", "确认内容", "性质"], [["首轮", "已夹稳；无掉落；释放后没有滚落", "原始分阶段确认"], ["第2～30轮", confirmation["answer"], "本轮整批确认，无独立逐轮时间戳"], ["每轮释放条件", confirmation["release_observation"], "操作者现场说明"]])
    summary = {"completed_cycles": 30, "operator_confirmed_physical_successes": 30, "continuation_failed_attempts": 1,
               "continuation_attempts_including_completed": 31, "completed_by_grip_mode": {"position_21_percent": 10, "current_contact": 20},
               "stage_feedback_rows": len(feedback), "max_joint_readback_error_deg": max(c["joint_max_error_deg"] for c in cycles),
               "max_current_mode_hold_drift_deg": max(c["hand_hold_max_drift_deg"] for c in cycles[10:]),
               "early_drop_attempt_separate": True, "cleanup_rest_disabled_verified": True,
               "firmware_version": "1.6.4", "speed_parameter": 2, "source_commit": subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip(),
               "notes": ["30轮为完整完成数；含超时的本批尝试数31，早期掉笔另列，不宣称全部历史尝试100%成功。", "240条阶段反馈中首轮有1阶段缺独立GETJPOS，六轴逻辑字段留空。", "动作事务耗时合计不是墙钟周期，也不是人工录入效率。", "不同夹持模式分开统计；电流夹持没有固定角度目标。", "历史首轮文件的remaining_cycles=29仅描述当时进度，当前总进度以本汇总为准。"]}
    save_json(TARGET / "统计摘要.json", summary)
    book_path = TARGET / "三十轮抓取实测数据.xlsx"
    book.save(book_path)
    verified = load_workbook(book_path, read_only=True)
    assert verified["逐轮结果"].max_row == 31
    assert verified["逐阶段七通道反馈"].max_row == 241
    verified.close()
    hashes = [{"path": path.relative_to(TARGET).as_posix(), "bytes": path.stat().st_size,
               "sha256": hashlib.sha256(path.read_bytes()).hexdigest()} for path in sorted(TARGET.rglob("*")) if path.is_file()]
    save_json(TARGET / "文件校验清单.json", hashes)
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    print(str(book_path))


if __name__ == "__main__":
    main()
