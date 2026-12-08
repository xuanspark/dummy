"""核对连续运行原始记录，绘制附录C用证据图。"""

from collections import Counter
import hashlib
import json
from pathlib import Path
import re
import shutil
import sys

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

if not __package__:
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from devtools.evidence_figure import render_control_compact as drawing


ROOT = Path(__file__).resolve().parents[2]
BASE = Path("测试结果/论文实机补测-20261205")
SESSION = BASE / "连续运行-1153"
OUTPUT = ROOT / SESSION / "图示"
SOURCES = []


def audit(cases, transactions, serial):
    """按来源行号记录命中；累计计数器与事件记录分别解释。"""
    hits = {name: {key: [] for key in ("cases", "transactions", "serial")}
            for name in ("事务失败", "应答超时", "连接异常", "设备状态异常", "执行中止")}
    timeout = re.compile(r"超时|timeout|timed[ _-]?out", re.I)
    connection = re.compile(r"连接异常|连接失败|串口.*(?:异常|失败|断开|中断|关闭)|接收异常|发送异常|读取异常|写入异常|断开连接|已断开|disconnected|connection.*(?:error|lost|closed)|SerialException|PermissionError", re.I)
    aborted = re.compile(r"abort(?:ed)?|cancel(?:led|ed)?|中止|已取消|取消执行|replaced", re.I)
    for kind, records in (("cases", cases), ("transactions", transactions), ("serial", serial)):
        for number, row in enumerate(records, 1):
            error = str(row.get("error") or "")
            event = str(row.get("case", row.get("event", "")))
            message = error + " " + event
            body = row.get("text", "") if kind == "serial" else "\n".join(row.get("lines", []))
            tags = dict(re.findall(r"\b(STATE|FAULT|TIMEOUT|ABORT|ERROR|CAN_DROP|ADD_FAIL):([^\s]+)", body))
            direction = str(row.get("direction", ""))
            if kind == "transactions" and (row.get("success") is False or bool(error)):
                hits["事务失败"][kind].append(number)
            if timeout.search(message) or (kind == "serial" and (
                timeout.search(direction) or re.search(r"超时|timed[ _-]?out|\bTimeout(?:Error)?\b(?!:)", body, re.I)
                or int(tags.get("TIMEOUT", "0")) > 0)):
                hits["应答超时"][kind].append(number)
            if connection.search(message + " " + direction + " " + body):
                hits["连接异常"][kind].append(number)
            actual = row.get("actual", {})
            abnormal = isinstance(actual, dict) and (
                actual.get("state", "NORMAL") != "NORMAL" or actual.get("fault", "none") != "none"
                or actual.get("all_online") is False or actual.get("hand_online") is False
                or actual.get("active") is True or actual.get("queue", 0) != 0)
            abnormal = abnormal or (kind == "cases" and (row.get("passed") is False or row.get("max_error_deg", 0) > 0.5))
            if kind == "serial" and direction == "rx":
                abnormal = abnormal or tags.get("STATE", "NORMAL") != "NORMAL" or tags.get("FAULT", "none") != "none"
                abnormal = abnormal or bool(re.search(r"(?:J|HD)\[\d+\] NL|stalled=1|\b\w+ Error:", body))
                abnormal = abnormal or any(int(tags.get(key, "0")) > 0 for key in ("ERROR", "CAN_DROP", "ADD_FAIL"))
            if abnormal:
                hits["设备状态异常"][kind].append(number)
            # CAN_TX中的ABORT计数单独取值，避免将ABORT:0误认为中止事件。
            abort_body = re.sub(r"\bABORT:\d+", "", body)
            if aborted.search(message) or (kind == "serial" and (aborted.search(abort_body) or int(tags.get("ABORT", "0")) > 0)):
                hits["执行中止"][kind].append(number)
    return hits


def table_sheet(book, name, caption, headers, rows, widths):
    sheet = book.create_sheet(name)
    sheet.append([caption])
    sheet.merge_cells(start_row=1, start_column=1, end_row=1, end_column=len(headers))
    sheet.append(headers)
    for row in rows:
        sheet.append(row)
    for row in sheet.iter_rows():
        for cell in row:
            cell.font = Font(name="微软雅黑", size=11, bold=cell.row <= 2)
            cell.alignment = Alignment(vertical="top", wrap_text=True)
    for cell in sheet[2]:
        cell.fill = PatternFill("solid", fgColor="EAF0F5")
    for index, width in enumerate(widths, 1):
        sheet.column_dimensions[get_column_letter(index)].width = width
    sheet.freeze_panes = "A3"
    sheet.auto_filter.ref = f"A2:{get_column_letter(len(headers))}{sheet.max_row}"
    sheet.print_title_rows = "1:2"
    sheet.sheet_properties.pageSetUpPr.fitToPage = True
    sheet.page_setup.orientation = "landscape"
    sheet.page_setup.paperSize = sheet.PAPERSIZE_A4
    sheet.page_setup.fitToWidth = 1
    sheet.page_setup.fitToHeight = 0
    return sheet


def markdown_table(caption, headers, rows):
    def cell(value):
        return str(value).replace("|", "\\|").replace("\n", "<br>")
    return "\n".join([caption, "", "| " + " | ".join(headers) + " |", "| " + " | ".join("---" for _ in headers) + " |"]
                     + ["| " + " | ".join(cell(value) for value in row) + " |" for row in rows])


def read(path, jsonl=True):
    raw = (ROOT / path).read_bytes()
    lines = raw.decode("utf-8-sig").splitlines()
    SOURCES.append({"file": path.as_posix(), "sha256": hashlib.sha256(raw).hexdigest(), "lines": len(lines)})
    return [json.loads(line) for line in lines] if jsonl else json.loads("\n".join(lines))


def inspect(cases, transactions, serial):
    for name, records in (("cases", cases), ("transactions", transactions), ("serial", serial)):
        print(name, len(records))
        for field in ("event", "direction", "success", "passed"):
            counts = Counter(str(row[field]) for row in records if field in row)
            if counts:
                print(field, json.dumps(counts, ensure_ascii=True))
    print("case_names", json.dumps(Counter(re.sub(r"C04_cycle_\d+_j1_-?\d+", "movement", row["case"]) for row in cases), ensure_ascii=True))
    print("system", json.dumps([row for row in serial if row.get("direction") not in ("rx", "tx")], ensure_ascii=True))
    for key in ("STATE", "FAULT", "TIMEOUT", "ABORT", "ERROR", "LAST_ERR", "CAN_DROP", "ADD_FAIL"):
        print(key, Counter(match.group(1) for row in serial for match in re.finditer(r"\b" + key + r":(\S+)", row.get("text", ""))))
    print("movement", json.dumps(cases[2], ensure_ascii=True))
    print("motion_commands", Counter(row["command"] for row in transactions if row["command"].startswith("&")))
    print("serial_tail", json.dumps(serial[-2:], ensure_ascii=True))


def main():
    cases = read(SESSION / "cases.jsonl")
    transactions = read(SESSION / "transactions.jsonl")
    serial = read(SESSION / "connection_01/serial.jsonl")
    summary = read(BASE / "连续运行正式数据/连续运行统计.json", False)
    assert len(cases) == 2277 and len(transactions) == 8529 and len(serial) == 61405
    if "--inspect" in sys.argv:
        inspect(cases, transactions, serial)
        return
    hits = audit(cases, transactions, serial)
    conditions, started, completed, cleanup, terminal = cases[0], cases[1], cases[2274], cases[2275], cases[2276]
    movements = [row for row in cases if re.fullmatch(r"C04_cycle_\d+_j1_-?\d+", row["case"])]
    cycles = [row for row in cases if row["case"] == "C04_cycle"]
    assert [row["cycle"] for row in cycles] == list(range(1, 569))
    assert len(movements) == summary["movement_records"] == 1704
    assert summary["transaction_count"] == len(transactions) == len({row["request"] for row in transactions})
    assert summary["started_at"] == started["at"] and summary["ended_at"] == completed["at"]
    assert summary["elapsed_s"] == completed["elapsed_s"] and summary["completed_cycles"] == 568
    assert summary["cycle_records"] == len(cycles)
    assert summary["max_joint_readback_error_deg"] == max(row["max_error_deg"] for row in movements) == 0.0
    assert summary["failed_transactions"] == len(hits["事务失败"]["transactions"]) == 0
    assert summary["recorded_aborts"] == len(hits["执行中止"]["cases"]) == 0
    assert all(row["success"] is True for row in transactions)
    assert all(row.get("passed") is True for row in cases if "passed" in row)
    assert all(row["command"].endswith(",2") for row in transactions if row["command"].startswith("&"))
    assert cleanup["passed"] and terminal["passed"]
    assert Counter(row["direction"] for row in serial) == {"system": 1, "tx": 8529, "rx": 52875}
    last_errors = [int(match.group(1)) for row in serial for match in re.finditer(r"\bLAST_ERR:(\d+)", row["text"])]
    changes = sum(left != right for left, right in zip(last_errors, last_errors[1:]))
    assert len(last_errors) == 3411 and set(last_errors) == {67} and changes == 0

    drawing.OUTPUT = OUTPUT
    OUTPUT.mkdir(parents=True, exist_ok=True)
    figure = drawing.Figure(1120)
    figure.rect(32, 24, 1536, 57, "#eaf0f5")
    figure.text(48, 35, "（a）测试条件与启动记录", size=39, bold=True, color=drawing.BLUE)
    first = [
        "日期：2026-12-05；全部时间为 +08:00；来源：cases.jsonl 第1—2行。",
        f'条件记录：{conditions["at"][11:26]}；计划 {conditions["requested_minutes"]:.0f} 分钟；有人监护、空载。',
        "运动路径：HOME姿态，仅J1依次 2°、−2°、0°；速度参数：2。",
        "允许关节回读误差：0.5°；要求在线节点：7；查询/运动超时：2 s / 60 s。",
        "电源：操作者提供12V/6A规格，未实测电压、电流；物理配重由操作者确认固定。",
        f'启动：{started["at"][11:26]}；事件：C04_started。',
        "范围：独立串口链路；不含带物抓取或Web页面稳定性；未采集温度测量值。",
    ]
    for index, value in enumerate(first):
        figure.text(48, 106 + index * 47, value, size=31, bold=index == 5)
    figure.rect(32, 465, 1536, 57, "#eaf0f5")
    figure.text(48, 476, "（b）循环完成与收尾记录", size=39, bold=True, color=drawing.GREEN)
    second = [
        f'{cases[2273]["at"][11:26]}　C04_cycle：第568个循环；passed=true。',
        f'{completed["at"][11:26]}　C04_completed：568个循环；passed=true。',
        f'实测运行时长：{completed["elapsed_s"]:.6f} s；逐点运动：1704条；完整事务：8529条。',
        f'{cleanup["at"][11:26]}　cleanup：NORMAL、fault=none、失能、无活动动作、队列0。',
        "REST关节读回：[−0.0, −75.0, 180.0, 0.0, 0.0, −0.01]°；收尾最大误差：0.01°。",
        f'收尾状态/位置事务：{cleanup["actual"]["status_request"]}/{cleanup["actual"]["position_request"]}；七节点在线；passed=true。',
        f'{terminal["at"][11:26]}　session_complete；passed=true。',
        "来源：cases.jsonl 第2274—2277行；时长显示取六位小数，原始精度保留在表C-3。",
    ]
    for index, value in enumerate(second):
        figure.text(48, 546 + index * 47, value, size=30, bold=index in (1, 6))
    figure.text(48, 953, "运动阶段最大关节回读误差为0.0°，收尾为0.01°；均非外部末端误差测量。", size=30, color=drawing.MUTED)
    caption = "图C-1 空载J1连续运行测试条件、起止时间与收尾记录"
    figure.text(48, 1043, caption, size=39, bold=True)
    outputs = figure.save("图C-1空载J1连续运行记录")

    rules = [
        ("事务失败", "transactions中success=false，或error非空。", "按事务记录计数；success缺失另作完整性核验。"),
        ("应答超时", "案例/事务error或事件名含超时、timeout、timed out；串口超时事件，或TIMEOUT计数>0。", "timeout_s为配置，不计事件；TIMEOUT:0不命中。"),
        ("连接异常", "error、事件名、串口方向或文本含连接失败/异常、串口断开/中断/关闭、收发读写异常或对应英文异常。", "首次正常连接不计异常；检查全部串口行。"),
        ("设备状态异常", "案例actual中state非NORMAL、fault非none、节点离线、活动未清/队列非0；passed=false或误差>0.5°；RX中非NORMAL、非none、NL、stalled=1、Error应答，或ERROR/CAN_DROP/ADD_FAIL>0。", "案例actual为逐点/收尾核验快照；RX的活动/队列不直接判异常。LAST_ERR单独说明。"),
        ("执行中止", "案例/事务错误或事件名含abort、cancel、中止、已取消、取消执行、replaced；串口同类事件，或ABORT>0。", "ABORT:0不命中；未将正常C04_completed/session_complete计为中止。"),
    ]
    audit_rows = [[name, rule, len(hits[name]["cases"]), len(hits[name]["transactions"]), len(hits[name]["serial"]),
                   sum(len(values) for values in hits[name].values()), note] for name, rule, note in rules]
    labels = [
        ("开始时间", "started_at", 5), ("结束时间", "ended_at", 6), ("运行时长/s", "elapsed_s", 7),
        ("完成循环数", "completed_cycles", 8), ("循环记录数", "cycle_records", 9),
        ("逐点运动记录数", "movement_records", 10), ("事务数量", "transaction_count", 11),
        ("失败事务数", "failed_transactions", 12), ("中止记录数", "recorded_aborts", 13),
        ("运动阶段最大关节回读误差/°", "max_joint_readback_error_deg", 14), ("适用范围", "scope", 15),
    ]
    summary_rows = [[label, str(summary[key]), key, line] for label, key, line in labels]
    transaction_headers = ["原件行号", "记录时间", "分组", "事务编号", "命令", "成功标记", "错误", "超时配置/s", "应答耗时/ms", "调用耗时/ms", "首响应耗时/ms", "终态响应耗时/ms", "响应原文", "完整JSON原文"]
    raw_transactions = (ROOT / SESSION / "transactions.jsonl").read_text(encoding="utf-8-sig").splitlines()
    transaction_rows = [[number, row["at"], row.get("group", ""), row["request"], row["command"], row["success"],
                         row.get("error", ""), row.get("timeout_s"), row.get("elapsed_ms"), row.get("call_elapsed_ms"),
                         row.get("first_response_ms"), row.get("terminal_response_ms"), "\n".join(row["lines"]), raw_transactions[number - 1]]
                        for number, row in enumerate(transactions, 1)]
    assert all(len(value) <= 32767 for row in transaction_rows for value in row if isinstance(value, str))
    book = Workbook()
    cover = book.active
    cover.title = "阅读说明"
    notes = [
        ["附录C图表与配套电子附件"],
        ["图C-1为独立PNG/SVG图片，图题位于下方；表C-1至C-3均为可编辑数据表，表题在首行。"],
        ["表C-1含8529条完整事务记录；完整JSON原文列保留所有字段。数值列用于筛选，精确原始表示以JSON列为准。"],
        ["表C-2按来源行数统计命中，同一事件可能出现在多个来源，不将合计解释为独立事故数量。"],
        ["LAST_ERR:67在3411条状态回读中保持不变，变化0次；当前FAULT均none，ERROR/TIMEOUT/ABORT均0，单列保留，不计为新增故障。"],
        ["表C-3值以文本保留原始精度；运动阶段回读误差0.0°与收尾0.01°分属不同范围。"],
        ["完整事务日志另存电子附件，逐字节复制并核对SHA-256；未修改任何原始证据。"],
        ["这是既有记录的整理与筛选，未重新运行实机测试，未证明Web页面稳定性、温升或外部末端精度。"],
    ]
    for row in notes:
        cover.append(row)
    cover.column_dimensions["A"].width = 130
    for row in cover:
        row[0].alignment = Alignment(wrap_text=True, vertical="top")
        row[0].font = Font(name="微软雅黑", size=11)
    caption1 = "表C-1 连续运行完整事务记录"
    caption2 = "表C-2 连续运行异常筛选条件与统计结果"
    caption3 = "表C-3 连续运行时长、循环次数与事务数量汇总"
    table_sheet(book, "表C-1完整事务", caption1, transaction_headers, transaction_rows,
                [12, 36, 32, 16, 30, 12, 30, 14, 16, 18, 18, 20, 65, 90])
    audit_headers = ["类别", "筛选条件", "案例命中/条", "事务命中/条", "串口命中/行", "合计命中", "计数说明"]
    sheet = table_sheet(book, "表C-2异常筛选", caption2, audit_headers, audit_rows, [18, 85, 15, 15, 15, 13, 70])
    for number in range(3, 8):
        sheet.row_dimensions[number].height = 90 if number == 6 else 60
    table_sheet(book, "表C-3运行汇总", caption3, ["项目", "数值或说明", "原始字段", "统计原件行号"], summary_rows, [35, 100, 38, 18])
    workbook_path = OUTPUT / "附录C连续运行数据表.xlsx"
    book.save(workbook_path)
    check = load_workbook(workbook_path, read_only=True, data_only=True)
    assert check["表C-1完整事务"].max_row == 8531
    for number, row in enumerate(check["表C-1完整事务"].iter_rows(min_row=3, values_only=True), 1):
        assert row[0] == number and row[13] == raw_transactions[number - 1]
    assert check["表C-2异常筛选"].max_row == 7 and check["表C-3运行汇总"].max_row == 13
    check.close()
    outputs.append(workbook_path)

    attachment = OUTPUT / "附录C配套电子附件"
    attachment.mkdir(exist_ok=True)
    transaction_copy = attachment / "连续运行完整事务记录.jsonl"
    shutil.copyfile(ROOT / SESSION / "transactions.jsonl", transaction_copy)
    assert transaction_copy.read_bytes() == (ROOT / SESSION / "transactions.jsonl").read_bytes()
    outputs.append(transaction_copy)
    descriptor = [["记录范围", "transactions.jsonl第1—8529行，原件顺序不变"], ["记录总数", 8529],
                  ["可编辑表", "附录C连续运行数据表.xlsx → 表C-1完整事务"], ["完整电子附件", "附录C配套电子附件/连续运行完整事务记录.jsonl"]]
    content = "# 附录C 连续运行原始记录与核验结果\n\n"
    content += "![空载J1连续运行记录](图C-1空载J1连续运行记录.png)\n\n" + caption + "\n\n"
    content += markdown_table(caption1, ["项目", "内容"], descriptor)
    content += "\n\n表C-1的8529条明细见配套Excel与电子附件，此处只列附件索引，不以索引替代完整记录。\n\n"
    content += markdown_table(caption2, audit_headers, audit_rows)
    content += "\n\n筛选范围：cases.jsonl第1—2277行、transactions.jsonl第1—8529行、connection_01/serial.jsonl第1—61405行。合计为来源记录命中数，不是去重后的独立事故数。\n\n"
    content += "`LAST_ERR:67`出现3411次、值变化0次；`FAULT`全部为`none`，`ERROR`、`TIMEOUT`、`ABORT`计数均为0。该持续字段单列保留，不按每次回读重复计为新增故障。串口方向记录为system=1、tx=8529、rx=52875，system仅有首次正常连接。\n\n"
    content += markdown_table(caption3, ["项目", "数值或说明", "原始字段", "统计原件行号"], summary_rows)
    content += "\n\n表C-3来自同级连续运行正式数据/连续运行统计.json第5—15行。运动阶段最大关节回读误差0.0°，收尾最大误差0.01°；均不能替代外部末端精度测量。\n\n"
    content += "图按16厘米宽、11.2厘米高排版，可优先插入SVG，或直接插入508 DPI的PNG原文件。图题在图下，所有表题在表上。本次仅整理原始记录，未重跑测试，未修改论文正文。\n"
    text_path = OUTPUT / "附录C连续运行图表.md"
    text_path.write_text(content, encoding="utf-8", newline="\n")
    outputs.append(text_path)
    assert all(hashlib.sha256((ROOT / item["file"]).read_bytes()).hexdigest() == item["sha256"] for item in SOURCES)
    manifest = {"sources": SOURCES, "source_unchanged": True, "screening_hits": hits,
                "screening_rules": [{"category": name, "rule": rule, "note": note} for name, rule, note in rules],
                "counts": {"cases": len(cases), "transactions": len(transactions), "serial": len(serial), "cycles": len(cycles), "movements": len(movements)},
                "last_error_observation": {"value": 67, "samples": len(last_errors), "changes": changes},
                "figure_source_lines": [1, 2, 2274, 2275, 2276, 2277],
                "table3_source_lines": [5, 15], "figure_size_cm": [16, 11.2],
                "outputs": [{"file": path.relative_to(OUTPUT).as_posix(), "sha256": hashlib.sha256(path.read_bytes()).hexdigest()} for path in outputs]}
    (OUTPUT / "附录C核验记录.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(json.dumps({"counts": manifest["counts"], "screening": {name: {kind: len(values) for kind, values in sources.items()} for name, sources in hits.items()}, "source_unchanged": True}, ensure_ascii=True))


if __name__ == "__main__":
    main()
