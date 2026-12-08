"""导出统计图B完整绘图数据，并生成原始记录节选图。"""

import csv
import hashlib
import json
import math
from pathlib import Path
import statistics
import sys

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

if not __package__:
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from devtools.evidence_figure import render_control_compact as drawing


ROOT = Path(__file__).resolve().parents[2]
BASE = Path("测试结果")
OUTPUT = ROOT / BASE / "统计图B数据与原始记录-20261208"
DEVICE = BASE / "论文实机补测-20261205/连续运行-1153/transactions.jsonl"
PAGE = BASE / "论文实机补测-20261206/追加专项补测/页面专项-1112/browser_cases.json"
ROS = BASE / "论文实机补测-20261205/参数补全/ROS接收统计.json"
OLD = BASE / "ROS实机链路复测-20261206-1430/07-prepare-reconnect/http.jsonl"
NEW = BASE / "第六章信息补全-20261207/通信异常耗时复测-2225/http.jsonl"
SUMMARY = BASE / "论文实机补测-20261205/连续运行正式数据/连续运行统计.json"
SOURCES = []
OUTPUTS = []


def read(path):
    raw = (ROOT / path).read_bytes()
    SOURCES.append({"file": path.as_posix(), "sha256": hashlib.sha256(raw).hexdigest()})
    return raw.decode("utf-8-sig").splitlines()


def percentile(values):
    ordered = sorted(values)
    position = (len(ordered) - 1) * 0.95
    lower = int(position)
    upper = min(lower + 1, len(ordered) - 1)
    return ordered[lower] + (ordered[upper] - ordered[lower]) * (position - lower)


def stats(values):
    assert all(isinstance(value, (int, float)) and math.isfinite(value) and value >= 0 for value in values)
    return {"samples": len(values), "min_ms": min(values), "mean_ms": statistics.mean(values),
            "median_ms": statistics.median(values), "p95_ms": percentile(values), "max_ms": max(values)}


def write_csv(name, headers, rows):
    path = OUTPUT / f"{name}.csv"
    with path.open("w", encoding="utf-8-sig", newline="") as stream:
        writer = csv.writer(stream, lineterminator="\n")
        writer.writerow(headers)
        writer.writerows(rows)
    with path.open(encoding="utf-8-sig", newline="") as stream:
        actual = list(csv.reader(stream))
    assert actual[0] == headers
    assert actual[1:] == [[str(value) for value in row] for row in rows]
    OUTPUTS.append(path)


def write_text(name, text):
    path = OUTPUT / name
    path.write_text(text + "\n", encoding="utf-8", newline="\n")
    OUTPUTS.append(path)


def title(figure, text):
    figure.text(45, figure.height - 72, text, size=39, bold=True)


def page_figure(lines, samples):
    figure = drawing.Figure(900)
    figure.text(45, 25, "连续样本1、2｜#GETJPOS｜原始字段及数值节选", size=36, bold=True)
    figure.rect(35, 86, 1530, 53, "#eaf0f5")
    for x, value in zip((50, 690, 1140), ("字段（计时值单位：ms）", "样本1", "样本2")):
        figure.text(x, 98, value, size=31, bold=True)
    fields = ["sample", "at", "command", "request_id", "http_status", "command_started_ms",
              "http_received_ms", "terminal_rendered_ms", "http_response_ms",
              "request_to_terminal_ms", "response_to_terminal_ms", "passed"]
    raw_samples = []
    for start in (524, 539):
        raw_samples.append({line.strip().split(": ", 1)[0].strip('"'):
                            line.strip().split(": ", 1)[1].rstrip(",").strip('"')
                            for line in lines[start:start + 15] if ": " in line})
    for index, field in enumerate(fields):
        y = 153 + index * 44
        if index % 2 == 0:
            figure.rect(35, y - 4, 1530, 43, "#f5f8fb")
        figure.text(50, y, field, size=29)
        for x, raw in zip((690, 1140), raw_samples):
            figure.text(x, y, raw[field], size=26 if field == "at" else 28)
    assert [raw["request_id"] for raw in raw_samples] == [str(row["request_id"]) for row in samples[:2]]
    figure.text(45, 704, "三个计时点为浏览器相对时钟；at保留原始UTC时间（Z），不与相对时钟混算。", size=29, color=drawing.MUTED)
    figure.text(45, 748, "口径：浏览器发起只读查询至终端呈现同事务响应；不等于机械状态变化至页面延迟。", size=28, color=drawing.MUTED)
    figure.text(45, 790, "来源：页面专项-1112/browser_cases.json 第525—554行；原字段节选排版。", size=28, color=drawing.MUTED)
    title(figure, "页面查询至终端显示的连续采样记录")
    OUTPUTS.extend(figure.save("页面查询至终端显示的连续采样记录"))


def ros_figure(lines):
    figure = drawing.Figure(975)
    figure.text(45, 25, "ROS状态接收统计｜原始字段及行号", size=36, bold=True)
    figure.rect(35, 85, 1530, 770, "#f5f8fb")
    for index, number in enumerate(range(3, 21)):
        y = 101 + index * 41
        figure.text(50, y, f"{number:02}", size=27, color=drawing.MUTED)
        figure.text(120, y, lines[number - 1], size=29)
    figure.text(45, 868, "来源：论文实机补测-20261205/参数补全/ROS接收统计.json 第3—20行。", size=29, color=drawing.MUTED)
    title(figure, "ROS状态接收窗口、样本量与间隔统计")
    OUTPUTS.extend(figure.save("ROS状态接收窗口、样本量与间隔统计"))


def exception_figure(old, new):
    figure = drawing.Figure(1070)
    figure.text(45, 25, "（a）2026-12-06 重连准备阶段｜原始记录第1—2行", size=35, bold=True)
    for index, row in enumerate(old):
        y = 92 + index * 145
        figure.text(45, y, f'{row["at"]}  {row["method"]} {row["path"]}', size=29)
        figure.text(45, y + 43, f'HTTP={row["status"]}；客户端耗时 elapsed_ms={row["elapsed_ms"]}', size=31)
        response = row["response"]
        detail = (f'connected=false；last_error={response["last_error"]}' if index == 0 else
                  f'事务 {response["id"]}；{response["lines"][0]}；响应内 elapsed_ms={response["elapsed_ms"]}')
        figure.text(45, y + 86, detail, size=29, color=drawing.BLUE)
    figure.text(45, 400, "来源：ROS实机链路复测-20261206-1430/07-prepare-reconnect/http.jsonl", size=28, color=drawing.MUTED)
    figure.text(45, 464, "（b）2026-12-07 断流耗时复测｜修复前与修复后", size=35, bold=True)
    columns = (45, 510, 720, 950, 1120)
    figure.rect(35, 520, 1530, 51, "#eaf0f5")
    for x, value in zip(columns, ("记录时间（+08:00）", "阶段", "命令", "HTTP", "客户端耗时/ms")):
        figure.text(x, 532, value, size=29, bold=True)
    for index, (number, row) in enumerate(new):
        y = 591 + index * 49
        values = (row["at"].split("T")[1].split("+")[0], "修复前" if number < 40 else "修复后",
                  row["request"]["command"], str(row["status"]), f'{row["elapsed_ms"]:.6f}')
        for x, value in zip(columns, values):
            figure.text(x, y, value, size=29)
    figure.text(45, 805, "四条均返回：设备应答超时，结果待核对；未自动重发。", size=31, color=drawing.BLUE)
    figure.text(45, 850, "来源：通信异常耗时复测-2225/http.jsonl 第21、23、48、50行。", size=29, color=drawing.MUTED)
    figure.text(45, 895, "（b）图中耗时显示六位小数，CSV保留原值；这些异常记录不纳入统计图B。", size=28, color=drawing.MUTED)
    figure.text(45, 940, "客户端耗时与响应内耗时分别保留；HTTP耗时不代表机械停止时间。", size=29, color=drawing.MUTED)
    title(figure, "通信异常与断流请求原始记录节选")
    OUTPUTS.extend(figure.save("通信异常与断流请求原始记录节选"))


def workbook(tables):
    book = Workbook()
    for index, (name, headers, rows) in enumerate(tables):
        sheet = book.active if index == 0 else book.create_sheet()
        sheet.title = name
        sheet.append(headers)
        for row in rows:
            sheet.append(row)
        sheet.freeze_panes = "A2"
        sheet.auto_filter.ref = sheet.dimensions
        for cell in sheet[1]:
            cell.font = Font(name="微软雅黑", bold=True, color="FFFFFF")
            cell.fill = PatternFill("solid", fgColor="244C70")
            cell.alignment = Alignment(wrap_text=True, vertical="center")
        sheet.row_dimensions[1].height = 40
        for column, header in enumerate(headers, 1):
            sheet.column_dimensions[get_column_letter(column)].width = min(48, max(17, len(header) * 1.7))
        for row in sheet.iter_rows(min_row=2):
            for cell in row:
                cell.font = Font(name="微软雅黑", size=10)
                if isinstance(cell.value, float):
                    cell.number_format = "0.000000"
    path = OUTPUT / "统计图B完整绘图数据.xlsx"
    book.save(path)
    check = load_workbook(path, read_only=True, data_only=True)
    for name, headers, rows in tables:
        sheet = check[name]
        assert sheet.max_row == len(rows) + 1 and sheet.max_column == len(headers)
    check.close()
    OUTPUTS.append(path)


def main():
    device_lines, page_lines, ros_lines, old_lines, new_lines, summary_lines = [
        read(path) for path in (DEVICE, PAGE, ROS, OLD, NEW, SUMMARY)]
    assert len(device_lines) == 8529
    transactions = [(line, json.loads(text)) for line, text in enumerate(device_lines, 1)]
    queries = [(line, row) for line, row in transactions if row["command"].startswith("#")]
    assert len(queries) == 6822
    samples = json.loads("[" + "\n".join(page_lines[524:974]) + "]")
    assert len(samples) == 30 and [row["sample"] for row in samples] == list(range(1, 31))
    assert samples == json.loads("\n".join(page_lines))[0]["samples"]
    assert all(row["passed"] and row["http_status"] == 200 for row in samples)
    assert all(row["success"] for _, row in queries)
    for row in samples:
        assert math.isclose(row["terminal_rendered_ms"] - row["command_started_ms"], row["request_to_terminal_ms"], abs_tol=1e-8)
        assert math.isclose(row["http_received_ms"] - row["command_started_ms"], row["http_response_ms"], abs_tol=1e-8)
        assert math.isclose(row["terminal_rendered_ms"] - row["http_received_ms"], row["response_to_terminal_ms"], abs_tol=1e-8)
    device_stats = stats([row["terminal_response_ms"] for _, row in queries])
    page_stats = stats([row["request_to_terminal_ms"] for row in samples])
    previous = json.loads("\n".join(summary_lines))["query_response"]
    assert all(math.isclose(device_stats[key], value, abs_tol=1e-10) for key, value in previous.items())
    OUTPUT.mkdir(parents=True, exist_ok=True)
    drawing.OUTPUT = OUTPUT
    device_headers = ["样本编号", "设备查询应答时延（ms）", "P95参考线（ms）", "原始行号", "事务编号", "命令", "记录时间", "成功"]
    device_rows = [[index, row["terminal_response_ms"], device_stats["p95_ms"], line, row["request"], row["command"], row["at"], row["success"]]
                   for index, (line, row) in enumerate(queries, 1)]
    page_headers = ["样本编号", "页面查询至显示时延（ms）", "P95参考线（ms）", "事务编号", "记录时间（UTC）", "发起查询计时点（ms）",
                    "HTTP返回计时点（ms）", "终端显示计时点（ms）", "HTTP应答耗时（ms）", "HTTP返回至显示耗时（ms）", "HTTP状态", "通过"]
    page_rows = [[row["sample"], row["request_to_terminal_ms"], page_stats["p95_ms"], row["request_id"], row["at"],
                  row["command_started_ms"], row["http_received_ms"], row["terminal_rendered_ms"], row["http_response_ms"],
                  row["response_to_terminal_ms"], row["http_status"], row["passed"]] for row in samples]
    summary_headers = ["子图", "样本数", "最小值（ms）", "均值（ms）", "中位数（ms）", "P95（ms）", "最大值（ms）"]
    summary_rows = [[name] + [data[key] for key in ("samples", "min_ms", "mean_ms", "median_ms", "p95_ms", "max_ms")]
                    for name, data in (("（a）设备查询应答", device_stats), ("（b）页面查询至显示", page_stats))]
    old = [json.loads(line) for line in old_lines[:2]]
    new = [(number, json.loads(new_lines[number - 1])) for number in (21, 23, 48, 50)]
    exception_headers = ["来源文件", "原始行号", "记录时间", "方法", "接口", "命令", "HTTP状态", "客户端耗时（ms）", "响应内耗时（ms）", "响应内容"]
    exception_rows = [[path.as_posix(), number, row["at"], row["method"], row["path"], (row["request"] or {}).get("command", ""),
                       row["status"], row["elapsed_ms"], row["response"].get("elapsed_ms", ""), json.dumps(row["response"], ensure_ascii=False)]
                      for path, number, row in [(OLD, index, row) for index, row in enumerate(old, 1)] + [(NEW, number, row) for number, row in new]]
    tables = [("设备查询应答6822条", device_headers, device_rows), ("页面查询至显示30条", page_headers, page_rows),
              ("统计摘要", summary_headers, summary_rows), ("异常记录6条", exception_headers, exception_rows)]
    for name, headers, rows in tables:
        write_csv(name, headers, rows)
    workbook(tables)
    write_text("原始记录指定行节选.txt", "\n\n".join([
        f"来源：{PAGE.as_posix()} 第525—554行\n" + "\n".join(page_lines[524:554]),
        f"来源：{ROS.as_posix()} 第3—20行\n" + "\n".join(ros_lines[2:20]),
        f"来源：{OLD.as_posix()} 第1—2行\n" + "\n".join(old_lines[:2]),
        f"来源：{NEW.as_posix()} 第21、23、48、50行\n" + "\n".join(new_lines[number - 1] for number in (21, 23, 48, 50))]))
    page_figure(page_lines, samples)
    ros_figure(ros_lines)
    exception_figure(old, new)
    assert all(hashlib.sha256((ROOT / item["file"]).read_bytes()).hexdigest() == item["sha256"] for item in SOURCES)
    manifest = {"sources": SOURCES, "source_unchanged": True, "device": device_stats, "page": page_stats,
                "percentile_method": "按升序排列，位置=(n-1)*0.95，在相邻值之间线性插值；与项目历史导出口径一致。",
                "source_ranges": {"device": [1, 8529], "page": [524, 975], "page_excerpt": [525, 554], "ros_excerpt": [3, 20]},
                "device_filter": "command.startswith('#')", "device_field": "terminal_response_ms", "page_field": "request_to_terminal_ms",
                "source_order_preserved": True, "excluded_outliers": 0, "figure_width_cm": 16, "png_dpi": 508,
                "outputs": [{"file": path.name, "sha256": hashlib.sha256(path.read_bytes()).hexdigest()} for path in OUTPUTS]}
    write_text("数据与图件核验.json", json.dumps(manifest, ensure_ascii=False, indent=2))
    print(json.dumps({"device": device_stats, "page": page_stats, "files": len(OUTPUTS), "source_unchanged": True}))


if __name__ == "__main__":
    main()
