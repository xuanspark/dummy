"""导出十二月五日后续补测；完整单段连续运行单独统计。"""

import argparse
import csv
from datetime import datetime
import hashlib
import json
from pathlib import Path
import re
import statistics

from openpyxl import Workbook
from openpyxl.chart import LineChart, Reference
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter


VERSION = "1.0.1"


def rows(path):
    return [json.loads(line) for line in path.read_text(encoding="utf-8-sig").splitlines() if line.strip()]


def percentile(values, fraction):
    ordered = sorted(values)
    index = (len(ordered) - 1) * fraction
    lower = int(index)
    upper = min(lower + 1, len(ordered) - 1)
    return ordered[lower] + (ordered[upper] - ordered[lower]) * (index - lower)


def stats(values):
    if not values:
        return {"samples": 0}
    return {"samples": len(values), "mean_ms": statistics.mean(values),
            "median_ms": statistics.median(values), "p95_ms": percentile(values, 0.95), "max_ms": max(values)}


def main():
    parser = argparse.ArgumentParser(description="后续补测证据导出")
    parser.add_argument("--session", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    events = rows(args.session / "cases.jsonl")
    transactions = rows(args.session / "transactions.jsonl")
    resources = rows(args.session / "resource_samples.jsonl") if (args.session / "resource_samples.jsonl").exists() else []
    started = next((row for row in events if row["case"] == "C04_started"), None)
    completed = next((row for row in events if row["case"] == "C04_completed"), None)
    cleanup = next((row for row in events if row["case"] == "cleanup"), None)
    terminal = next((row for row in events if row["case"] == "session_complete"), None)
    cycles = [row for row in events if row["case"] == "C04_cycle"]
    movements = [row for row in events if re.fullmatch(r"C04_cycle_\d+_j1_-?\d+", row["case"])]
    aborted = [row for row in events if row["case"] == "session_aborted"]
    if not started or not completed or completed["elapsed_s"] < 3600 or not cleanup or not cleanup.get("passed") or not terminal:
        raise RuntimeError("单段60分钟及REST失能收尾未完整完成，不生成完成报告")
    if aborted or any(not row.get("success") for row in transactions) or any(not row.get("passed") for row in movements):
        raise RuntimeError("存在失败记录，需单独核对，不能导出为完整无故障通过")
    if [row["cycle"] for row in cycles] != list(range(1, completed["cycles"] + 1)) or len(movements) != completed["cycles"] * 3:
        raise RuntimeError("循环或逐点记录数量不一致，停止生成完成报告")
    if len({row["request"] for row in transactions}) != len(transactions):
        raise RuntimeError("同一会话出现重复事务号，停止生成完成报告")
    summary = {
        "generated_at": datetime.now().astimezone().isoformat(), "export_version": VERSION,
        "session": str(args.session), "started_at": started["at"], "ended_at": completed["at"],
        "elapsed_s": completed["elapsed_s"], "completed_cycles": completed["cycles"],
        "cycle_records": len(cycles), "movement_records": len(movements),
        "transaction_count": len(transactions), "failed_transactions": 0,
        "recorded_aborts": len(aborted), "max_joint_readback_error_deg": max(row["max_error_deg"] for row in movements),
        "scope": "单段有人监护空载J1小幅往返；不含带物抓取或Web页面稳定性",
        "position_scope": "控制器显示分辨率下的关节回读误差，不等同外部末端误差",
        "query_response": stats([row["terminal_response_ms"] for row in transactions if row["command"].startswith("#") and "terminal_response_ms" in row]),
        "motion_completion": stats([row["terminal_response_ms"] for row in transactions if row["command"].startswith("&") and "terminal_response_ms" in row]),
        "cleanup": cleanup,
        "resource_observation": {
            "samples": len(resources),
            "started_at": resources[0]["at"] if resources else None,
            "ended_at": resources[-1]["at"] if resources else None,
            "max_working_set_bytes": max(row["working_set_bytes"] for row in resources) if resources else None,
            "max_private_bytes": max(row["private_bytes"] for row in resources) if resources else None,
            "max_handles": max(row["handles"] for row in resources) if resources else None,
            "scope": "资源监控在试验进行中启动，只统计其实际覆盖的时间段",
        },
        "operator_observation": None,
        "web_unresponsive_count": None,
        "physical_temperature_measurement": None,
    }
    args.output.mkdir(parents=True, exist_ok=False)
    (args.output / "连续运行统计.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    book = Workbook()
    if book.active is not None:
        book.remove(book.active)

    def table(name, headers, data):
        page = book.create_sheet(name)
        page.append(headers)
        for row in data:
            page.append(row)
        page.freeze_panes = "A2"
        page.auto_filter.ref = page.dimensions
        for cell in page[1]:
            cell.font = Font(color="FFFFFF", bold=True)
            cell.fill = PatternFill("solid", fgColor="173B54")
        with (args.output / f"{name}.csv").open("x", encoding="utf-8-sig", newline="") as stream:
            writer = csv.writer(stream)
            writer.writerow(headers)
            writer.writerows(data)
        return page

    overview = table("连续运行汇总", ["项目", "值"], [
        ["正式开始", summary["started_at"]], ["结束", summary["ended_at"]],
        ["单段运行秒数", summary["elapsed_s"]], ["完整循环数", summary["completed_cycles"]],
        ["运动指令数", summary["movement_records"]], ["事务数", summary["transaction_count"]],
        ["失败事务数", 0], ["最大关节回读误差（度）", summary["max_joint_readback_error_deg"]],
        ["REST失能收尾", cleanup["passed"]], ["现场发热及机械观察", "待操作者确认"],
        ["页面无响应统计", "本轮不测Web页面"], ["试验范围", summary["scope"]],
    ])
    cycle_page = table("逐循环记录", ["时间", "完整循环", "累计运行秒数", "通过"],
                       [[row["at"], row["cycle"], row["elapsed_s"], row["passed"]] for row in cycles])
    chart = LineChart()
    chart.title = "单段空载连续运行进度"
    chart.x_axis.title = "完整循环"
    chart.y_axis.title = "累计秒数"
    chart.add_data(Reference(cycle_page, min_col=3, min_row=1, max_row=len(cycles) + 1), titles_from_data=True)
    chart.set_categories(Reference(cycle_page, min_col=2, min_row=2, max_row=len(cycles) + 1))
    overview.add_chart(chart, "D2")
    table("逐点关节回读", ["时间", "动作编号", "目标J1", "反馈J1", "最大六轴回读误差（度）", "通过"],
          [[row["at"], row["case"], row["target_deg"][0], row["actual"]["joints_deg"][0], row["max_error_deg"], row["passed"]] for row in movements])
    table("事务时延", ["时间", "组别", "事务号", "命令", "成功", "首包毫秒", "终包毫秒", "时延含义"], [
        [row["at"], row["group"], row["request"], row["command"], row["success"], row.get("first_response_ms"), row.get("terminal_response_ms"),
         "动作完成耗时" if row["command"].startswith(("&", "!")) else "查询应答耗时"] for row in transactions
    ])
    table("资源采样", ["时间", "进程CPU秒", "工作集字节", "私有内存字节", "句柄", "线程"], [
        [row["at"], row["cpu_s"], row["working_set_bytes"], row["private_bytes"], row["handles"], row["threads"]] for row in resources
    ])
    for page in book:
        for index, column in enumerate(page.columns, start=1):
            width = min(70, max(15, max(len(str(cell.value or "")) for cell in list(column)[:80]) + 2))
            page.column_dimensions[get_column_letter(index)].width = width
    book.save(args.output / "连续运行实测数据.xlsx")
    manifest = []
    for path in sorted(args.session.rglob("*")):
        if path.is_file():
            manifest.append({"path": str(path), "size": path.stat().st_size, "sha256": hashlib.sha256(path.read_bytes()).hexdigest()})
    (args.output / "原始证据校验.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False))


if __name__ == "__main__":
    main()
