"""将本轮原始日志和历史正式证据导出为中文工作簿，不补造缺失测量。"""

import csv
from datetime import datetime
import hashlib
import importlib.metadata
import json
from pathlib import Path
import platform
import re
import shutil
import sqlite3
import statistics
import subprocess
import sys

from openpyxl import Workbook
from openpyxl.chart import LineChart, Reference
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter


ROOT = Path(__file__).resolve().parents[1]
FOLDER = ROOT / "测试结果" / "论文实机补测-20261204"
HISTORY = ROOT / "测试结果" / "论文补测-20261126"


def load_lines(path):
    if not path.exists():
        return []
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def csv_rows(path):
    with path.open(encoding="utf-8-sig", newline="") as source:
        return list(csv.DictReader(source))


def json_text(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, default=str)


def percentile(values, fraction):
    values = sorted(values)
    if not values:
        return None
    index = (len(values) - 1) * fraction
    lower = int(index)
    upper = min(lower + 1, len(values) - 1)
    return values[lower] + (values[upper] - values[lower]) * (index - lower)


def table_digest(connection, table):
    rows = [json_text(list(row)) for row in connection.execute(f'SELECT * FROM "{table}"')]
    return hashlib.sha256("\n".join(sorted(rows)).encode("utf-8")).hexdigest(), len(rows)


def database_backup(source, destination):
    with sqlite3.connect(source.resolve().as_uri() + "?mode=ro", uri=True) as original:
        original.execute("BEGIN")
        with sqlite3.connect(destination) as backup:
            original.backup(backup)
        tables = [row[0] for row in original.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")]
        before = {name: table_digest(original, name) for name in tables}
    restored = destination.with_name(destination.stem + "_restored.db")
    shutil.copy2(destination, restored)
    with sqlite3.connect(restored) as connection:
        integrity = connection.execute("PRAGMA integrity_check").fetchone()[0]
        after = {name: table_digest(connection, name) for name in tables}
    return {"source": str(source.relative_to(ROOT)), "backup": str(destination.relative_to(ROOT)),
            "restored": str(restored.relative_to(ROOT)), "integrity_check": integrity,
            "tables": before, "fields_equal": before == after,
            "sha256": hashlib.sha256(destination.read_bytes()).hexdigest()}


def main():
    stamp = datetime.now().strftime("%H%M%S")
    target = FOLDER / f"导出-{stamp}"
    target.mkdir(parents=True, exist_ok=False)
    book = Workbook()
    if book.active is not None:
        book.remove(book.active)

    def sheet(name, headers, rows):
        page = book.create_sheet(name)
        page.append(headers)
        for row in rows:
            page.append([json_text(v) if isinstance(v, (list, dict, tuple)) else v for v in row])
        page.freeze_panes = "A2"
        page.auto_filter.ref = page.dimensions
        for cell in page[1]:
            cell.fill = PatternFill("solid", fgColor="173B54")
            cell.font = Font(color="FFFFFF", bold=True)
        for row in page.iter_rows(min_row=2):
            for cell in row:
                cell.alignment = Alignment(vertical="top", wrap_text=True)
        for number, cells in enumerate(page.columns, 1):
            width = min(64, max(14, max(len(str(cell.value or "")) for cell in list(cells)[:150]) + 2))
            page.column_dimensions[get_column_letter(number)].width = width
        with (target / f"{name}.csv").open("w", encoding="utf-8-sig", newline="") as output:
            writer = csv.writer(output)
            writer.writerow(headers)
            writer.writerows(rows)

    transactions = []
    cases = []
    for path in sorted(FOLDER.glob("session_*/transactions.jsonl")):
        for row in load_lines(path):
            row["source_file"] = str(path.relative_to(ROOT))
            transactions.append(row)
    for path in sorted(FOLDER.glob("session_*/cases.jsonl")):
        for row in load_lines(path):
            row["source_file"] = str(path.relative_to(ROOT))
            cases.append(row)
    for path in sorted(FOLDER.glob("recovery_*/transactions.jsonl")):
        for row in load_lines(path):
            row["source_file"] = str(path.relative_to(ROOT))
            transactions.append(row)
    for path in FOLDER.glob("node7_*/transactions.jsonl"):
        for row in load_lines(path):
            row["source_file"] = str(path.relative_to(ROOT))
            transactions.append(row)
    http = load_lines(FOLDER / "web_serial" / "http.jsonl")
    restarts = load_lines(FOLDER / "web_serial" / "restart_cases.jsonl")
    page_path = FOLDER / "页面只读查询显示时延.json"
    page_samples = json.loads(page_path.read_text(encoding="utf-8")) if page_path.exists() else []
    code = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
    packages = {name: importlib.metadata.version(name) for name in ("fastapi", "uvicorn", "pydantic", "pyserial", "openpyxl")}
    platform_rows = [
        ["A01", "机械臂平台", "Dummy六旋转关节机械臂，另有独立手爪通道；具体改装、固定方式和夹具安装待现场补充", "源码核实；实物信息待补", "dummy/dummy-ref-core-fw/Robot/instances/dummy_robot.h"],
        ["A02", "REF主控", "历史只读识别STM32F405；本次串口固件v1.6.4，构建Nov 23 2026 21:45:15", "历史芯片记录与本次版本回读", "固件信息清单-20261122.md"],
        ["A02", "驱动板", "历史J1～J3为42电机板、J4～J7为35板，STM32F103；准确电机铭牌和驱动固件版本未在本次独立读取", "历史硬件记录", "固件信息清单-20261122.md"],
        ["A04", "反馈方式", "驱动编码器角度经CAN返回电机转数，主控按减速比换算；不是外部末端测量。手爪有角度及堵转状态，未证实独立力传感器", "源码核实", "dummy/dummy-ref-core-fw/Robot/actuators/ctrl_step/ctrl_step.cpp"],
        ["A05", "通信拓扑", "Windows上位机→USB虚拟串口COM3、115200 8N1→REF→CAN标准帧→节点1～7", "本次串口实测与源码", "test/paper_live_bench.py；ctrl_step.cpp"],
        ["A06", "运行环境", f"Python {platform.python_version()}；SQLite {sqlite3.sqlite_version}；{json_text(packages)}", "本次解释器读取", sys.executable],
        ["A06", "前端", "Vue 3，Vite；当前直接依赖无Element Plus；普通版1.2.0、ROS版0.4.0", "依赖清单与构建", "host-pc/frontend/package.json；teach-studio/frontend/package.json"],
        ["A07", "部署", "Windows普通串口版本轮测试端口8027；ROS虚拟机192.168.2.5端口22连接超时，未在本轮执行ROS在线查询", "本次运行及网络探测", "web_serial/http.jsonl"],
        ["A08", "ROS证据范围", "本轮只提取接口源码；历史ROS记录使用模拟驱动，不作为ROS实机端到端记录", "源码及历史日志", "teach-studio/ros2_ws/src/robot_nodes"],
        ["A09", "状态同步", "当前前端HTTP轮询650ms；串口后台间隔400ms且查询顺序执行，状态3秒过期；另有WebSocket接口200ms但当前界面未使用", "源码配置，不作为实测周期", "shared/workbench/useWorkbench.js；shared/device/robot_link/device.py；host-pc/backend/app/main.py"],
        ["A10", "串口格式", "单行ASCII，LF结束；T:事务号 命令，R:同事务号 应答；多行查询等待End；Error或Replaced不当成功", "源码及本次日志", "shared/device/robot_link/transport.py"],
        ["A11", "速度参数", "运动速度输入(0,100]为内部速度参数。同步规划按关节位移×减速比计算，底层电机速度为r/s；不能把输入100直接写成关节100°/s。HOME/REST固定使用10", "源码核实", "dummy_robot.cpp::MoveJ、SetJointSpeed、Homing、Resting"],
        ["A12", "安全", "软件!STOP保留队列；超时不自动重发；故障或离线阻止后续测试。硬件急停形式、独立断电及现场固定方式需实物确认", "源码与本次阻止运动记录", "test/paper_live_bench.py"],
        ["A13", "目标来源", "当前上位机使用人工输入或拖动采集的六关节目标及手爪动作；未完成视觉目标链路验证", "当前界面和控制代码", "shared/workbench/Integrated/Teach；shared/device/robot_link/device.py"],
        ["A14", "持久化", "SQLite实际有programs、points、settings、tasks、task_events五张业务表；串口日志另存JSONL，独立人工实验另存trials.jsonl", "建表代码和数据库核验", "host-pc/backend/app/core/store.py"],
        ["条件", "提交号", code, "本次git读取；采集工具为工作区新增文件", "git HEAD"],
        ["条件", "现场许可", "操作者确认固定、空载、无人接触、有人监护并允许低速小幅和手爪测试；后续表示可配合量具、工件、60分钟监护", "本轮对话", "2026-12-04现场确认"],
        ["条件", "仍待填写", "供电电压；实际固定方式；工件尺寸质量；夹爪可用开口；量具型号、分辨率、方向；现场照片及视频", "未采集", "不得以源码默认值代替实物测量"],
    ]
    sheet("平台与版本", ["编号", "项目", "内容", "核对性质", "证据"], platform_rows)

    limits = {}
    for row in transactions:
        for line in row.get("lines", []):
            match = __import__("re").match(r"LIMIT NODE:(\d+) (ACC|SPEED|CURRENT):([\d.]+)", line)
            if match:
                limits[(int(match[1]), match[2])] = float(match[3])
    ranges = [(-170, 170), (-75, 90), (35, 180), (-180, 180), (-100, 100), (-180, 180)]
    sheet("关节参数", ["通道", "电机板类别_历史", "源码减速比", "源码步距角", "源码细分", "逻辑下限_度", "逻辑上限_度", "回读加速度", "回读速度上限", "回读电流上限_A", "备注"],
          [[f"J{i}", "42板" if i <= 3 else "35板", 30 if i == 6 else 50, 1.8, 256, *ranges[i - 1],
            limits.get((i, "ACC")), limits.get((i, "SPEED")), limits.get((i, "CURRENT")), "电机规格及机械减速比仍需铭牌确认；源码配置与实测区分"] for i in range(1, 7)] +
          [["手爪7", "35板", 8, 1.8, 256, None, None, limits.get((7, "ACC")), limits.get((7, "SPEED")), limits.get((7, "CURRENT")), "源码构造ratio=8；原始闭合0.00°、张开−194.38°；离线时角度无效"]])

    interface_rows = []
    for path in (ROOT / "teach-studio/ros2_ws/src/robot_interfaces").rglob("*"):
        if path.suffix in (".msg", ".srv", ".action"):
            interface_rows.append(["ROS类型", path.stem, path.suffix[1:], path.read_text(encoding="utf-8"), "源码清单，本轮未在线构建", str(path.relative_to(ROOT))])
    for name, kind, detail in [
        ("/robot/status", "话题", "RobotStatus，定时器0.05秒，队列深度10"),
        ("/joint_states", "话题", "sensor_msgs/JointState，sensor_data QoS"),
        ("/task/status", "话题", "TaskStatus，心跳0.5秒及事件更新"),
        ("/robot/execute_step", "动作", "ExecuteStep"), ("/task/execute_program", "动作", "ExecuteProgram"),
        ("/robot/get_limits", "服务", "GetLimits"), ("/robot/set_parameter", "服务", "SetParameter"),
        ("/driver/set_teach_mode", "服务", "SetTeachMode"), ("/robot/set_teach_mode", "服务", "SetTeachMode"),
        ("/driver/device", "服务", "DeviceCommand"), ("/driver/control_step", "服务", "ControlTask"),
        ("/task/control", "服务", "ControlTask"),
        ("#STATUS", "串口查询", "Status OK至Status End；事务号关联"),
        ("#GETJPOS", "串口查询", "六个逻辑关节角度°；H为手爪状态码，不是原始手爪角度"),
        ("&j1,j2,j3,j4,j5,j6,speed", "串口运动", "六轴目标为逻辑角度°，等待最终OK而非Accepted"),
        ("!HD_POS percent", "串口运动", "百分比0～100；须先!HD_O建立参考"),
        ("!START／!HOME／!CLOSE", "串口运动", "使能并REST／工作HOME／REST、闭爪、失能"),
        ("!PAUSE／!STOP／!RESUME", "串口控制", "暂停／急停保留队列／显式恢复"),
        ("命令长度", "协议约束", "ascii_protocol消息文本128字节，命令有效长度1～127，事务前缀另解析；主机通用传输层240并不改变固件上限"),
    ]:
        interface_rows.append([kind, name, detail, None, "源码核实，实测部分见原始日志", "ascii_protocol.cpp；robot_nodes"])
    sheet("接口与协议", ["分类", "名称", "说明或类型", "字段", "状态", "证据"], interface_rows)
    protocol_doc = ROOT / "命令清单.md"
    command_lines = [[line.strip(), "命令清单及固件源码核对；不代表本轮全部执行", str(protocol_doc.relative_to(ROOT))]
                     for line in protocol_doc.read_text(encoding="utf-8").splitlines() if line.startswith("|") and "`" in line]
    sheet("完整命令清单", ["命令与参数说明", "性质", "证据"], command_lines)

    function_rows = []
    for row in cases:
        function_rows.append([row.get("case"), row.get("at"), row.get("iteration"), row.get("passed"), row.get("error"), json_text(row), row["source_file"]])
    for row in http:
        if str(row.get("case", "")).startswith(("B09_", "B11_", "D02_")):
            function_rows.append([row["case"], row["at"], None, row["status"] < 300 if row["case"].startswith(("B09", "B11")) else row["status"] == 422 if row["method"] == "POST" else None,
                                  None, json_text(row), "web_serial/http.jsonl"])
    for row in restarts:
        function_rows.append([row["case"], row["at"], row["iteration"], row["passed"], None, json_text(row), "web_serial/restart_cases.jsonl"])
    sheet("功能测试", ["用例", "时间", "轮次", "符合预期", "异常", "实际结果", "日志"], function_rows)

    motion_rows = []
    seven_rows = []
    hand_rows = []
    control_rows = []
    for row in cases:
        name = str(row.get("case", ""))
        actual = row.get("actual", {})
        joints = actual.get("joints_deg", [None] * 6)
        target_joints = row.get("target_deg", [None] * 6)
        if "target_deg" in row and name != "seven_channel":
            motion_rows.append([row["at"], name, *target_joints, *joints, row.get("max_error_deg"),
                                row.get("passed"), actual.get("state"), actual.get("fault"),
                                actual.get("status_request"), actual.get("position_request"), row["source_file"]])
        if name in ("seven_channel", "B05"):
            hand_rows.append([row["at"], name, row.get("iteration"), row.get("loop"), row.get("point"),
                              row.get("target_percent"), row.get("target_raw_deg"), actual.get("hand_raw_deg"),
                              actual.get("closed_deg"), actual.get("opened_deg"), row.get("hand_error_deg"),
                              row.get("allowed_error_deg"), row.get("passed"), row["source_file"]])
        if name == "seven_channel":
            joint_error = max(abs(a - b) for a, b in zip(target_joints, joints))
            seven_rows.append([row["at"], row["loop"], row["point"], *target_joints, *joints,
                               joint_error, row["target_percent"], row["target_raw_deg"], actual["hand_raw_deg"],
                               row["hand_error_deg"], row["allowed_error_deg"], actual["closed_deg"],
                               actual["opened_deg"], row["passed"] and joint_error <= 0.5,
                               actual["status_request"], actual["position_request"], row["source_file"]])
        if name.startswith(("B06", "B07", "B08")) or name == "cleanup":
            control_rows.append([row["at"], name, row.get("iteration"), row.get("passed"), row.get("elapsed_s"),
                                 actual.get("state"), actual.get("enabled"), actual.get("homed"), actual.get("active"),
                                 actual.get("queue"), actual.get("fault"), joints, actual.get("hand_raw_deg"),
                                 row.get("before"), row.get("after"), row["source_file"]])
    joint_headers = [f"目标J{i}_度" for i in range(1, 7)] + [f"反馈J{i}_度" for i in range(1, 7)]
    sheet("六轴逐点反馈", ["时间", "用例", *joint_headers, "最大回读误差_度", "通过", "状态", "故障", "状态事务号", "位置事务号", "日志"], motion_rows)
    sheet("七通道逐轮反馈", ["时间", "轮次", "点号", *joint_headers, "六轴最大回读误差_度", "手爪百分比", "手爪目标原始角度", "手爪反馈原始角度",
                             "手爪误差_度", "手爪允许误差_度", "闭合标定端_度", "张开标定端_度", "通过", "状态事务号", "位置事务号", "日志"], seven_rows)
    sheet("手爪逐次反馈", ["时间", "用例", "开合轮次", "回放轮次", "点号", "百分比", "目标原始角度", "反馈原始角度", "闭合标定端", "张开标定端", "误差_度", "允许误差_度", "通过", "日志"], hand_rows)
    sheet("暂停停止与收尾", ["时间", "用例", "轮次", "通过", "等待状态转换秒", "状态", "使能", "已HOME", "活动任务", "队列", "故障", "六轴反馈", "手爪反馈", "保持前", "保持后", "日志"], control_rows)

    latency_rows = [[row.get("group"), row.get("request", row.get("id")), row.get("command"), row.get("at"),
                     row.get("sent_ns"), row.get("first_rx_ns"), row.get("last_rx_ns"), row.get("first_response_ms"),
                     row.get("terminal_response_ms"), row.get("timeout_s"), row.get("success"), row.get("error"), row["source_file"]]
                    for row in transactions]
    sheet("响应时延", ["试验", "事务号", "命令", "时间", "发送单调纳秒", "首响应单调纳秒", "末响应单调纳秒", "首响应毫秒", "完整事务毫秒", "超时秒", "成功", "异常", "日志"], latency_rows)
    query_samples = [row for row in transactions if str(row.get("group", "")).startswith("B02_") and row.get("command") == "#STATUS"]
    successful = [row for row in query_samples if row.get("success") and "terminal_response_ms" in row]
    values = [row["terminal_response_ms"] for row in successful]
    stats = {"status_query_samples": len(query_samples), "status_query_success": len(successful),
             "status_query_failed": len(query_samples) - len(successful), "timeout_count": sum("超时" in row.get("error", "") for row in query_samples),
             "mean_ms": statistics.mean(values) if values else None, "median_ms": statistics.median(values) if values else None,
             "p95_ms": percentile(values, .95), "max_ms": max(values) if values else None,
             "first_response_mean_ms": statistics.mean(row["first_response_ms"] for row in successful) if successful else None,
             "connection_samples": sum(row.get("case") == "B01" for row in cases),
             "web_read_samples": sum(str(row.get("case", "")).startswith("B09_") for row in http),
             "web_read_success": sum(str(row.get("case", "")).startswith("B09_") and row["status"] == 200 for row in http),
             "invalid_input_rejected": sum(str(row.get("case", "")).startswith("D02_") and row["method"] == "POST" and row["status"] == 422 for row in http),
             "motion_success_cases": sum(row.get("passed") is True and str(row.get("case", "")).startswith("B03_J") for row in cases),
             "home_success_cases": sum(row.get("case") == "B04" and row.get("passed") is True for row in cases),
             "hand_success_actions": sum(row.get("case") == "B05" and row.get("passed") is True for row in cases),
             "seven_channel_feedback": sum(row.get("case") == "seven_channel" for row in cases)}
    stats.update(pause_resume_success=sum(row.get("case") == "B06" and row.get("passed") is True for row in cases),
                 stop_resume_success=sum(row.get("case") == "B07" and row.get("passed") is True for row in cases),
                 repeated_point_success=sum(str(row.get("case", "")).startswith("B08_") and row.get("passed") is True for row in cases),
                 cleanup_success=sum(row.get("case") == "cleanup" and row.get("passed") is True for row in cases),
                 aborted_sessions=sum(row.get("case") == "session_aborted" for row in cases),
                 seven_channel_max_joint_error_deg=max((r[15] for r in seven_rows), default=None),
                 seven_channel_max_hand_error_deg=max((r[19] for r in seven_rows), default=None))
    display_values = [row["request_to_terminal_ms"] for row in page_samples if row.get("passed")]
    stats.update(page_display_samples=len(page_samples), page_display_success=len(display_values),
                 page_display_mean_ms=statistics.mean(display_values) if display_values else None,
                 page_display_p95_ms=percentile(display_values, .95), page_display_max_ms=max(display_values) if display_values else None,
                 gateway_restart_samples=len(restarts), gateway_restart_success=sum(row["passed"] for row in restarts))
    sheet("统计摘要", ["指标", "数值", "说明"], [[key, value, "状态查询100次为节点7离线条件；运动数据使用恢复在线后的独立会话；显示时延为只读查询到终端呈现"] for key, value in stats.items()])
    sheet("页面显示时延", ["次数", "时间", "事务号", "HTTP应答毫秒", "查询到终端显示毫秒", "HTTP应答到终端显示毫秒", "成功", "定义"],
          [[row["sample"], row["at"], row["request_id"], row["http_response_ms"], row["request_to_terminal_ms"], row["response_to_terminal_ms"], row["passed"], row["definition"]] for row in page_samples])
    sheet("状态查询100次", ["时间", "事务号", "完整事务毫秒", "首响应毫秒", "成功", "日志"],
          [[row["at"], row["request"], row.get("terminal_response_ms"), row.get("first_response_ms"), row.get("success"), row["source_file"]] for row in query_samples])
    chart_sheet = book.create_sheet("时延图")
    for number, (source, column, title) in enumerate((("状态查询100次", 3, "串口状态查询完整应答时延"), ("页面显示时延", 5, "只读查询至页面终端显示时延"))):
        page = book[source]
        if page.max_row > 1:
            chart = LineChart()
            chart.title = title
            chart.y_axis.title = "毫秒"
            chart.x_axis.title = "记录序号"
            chart.add_data(Reference(page, min_col=column, min_row=1, max_row=page.max_row), titles_from_data=True)
            chart.width, chart.height = 24, 11
            chart_sheet.add_chart(chart, f"A{1 + number * 23}")

    sheet("重复定位", ["目标点", "次数", "起始条件", "X毫米", "Y毫米", "Z毫米", "负载克", "测量仪器", "状态", "证据"],
          [[None, None, None, None, None, None, None, None, "等待外部测量；关节回读不代替末端定位", None]])
    sheet("抓取记录", ["次数", "任务编号", "工件条件", "夹持", "抬升", "转移", "释放", "耗时秒", "成功", "失败原因", "状态"],
          [[None, None, None, None, None, None, None, None, None, None, "尚未建立经现场确认的抓取点位，不把空载手爪动作计为抓取"]])
    sheet("异常与状态迁移", ["时间", "事件", "结果", "是否允许新运动", "自动重试", "日志"],
          [[row.get("at"), row.get("case"), row.get("error", json_text(row.get("actual", {}))), False, False, row["source_file"]] for row in cases if row.get("case") in ("session_aborted", "failure_state", "failure_stop_error")] +
          [["2026-12-04T22:13:29+08:00", "初始全节点在线", "七节点OL，失能，无故障", False, False, "session_2215/transactions.jsonl"],
           ["2026-12-04T22:21:03+08:00", "节点7离线", "HD[7] NL，运动前检查拦截，未发送运动", False, False, "session_2218/transactions.jsonl"],
           ["2026-12-04T22:28:24+08:00", "操作者确认重新上电后的复查", "CAN累计计数重新开始，HD[7]仍NL；具体离线原因未查明", False, False, "node7_powercycle_2228/transactions.jsonl"],
           ["2026-12-04T22:36:59+08:00", "节点7恢复后的独立核验", "#ONLINE 7、#GETPID 7、#GETLIMIT 7及#STATUS均有效；全节点在线，无故障，失能空队列", True, False, "node7_diagnosis_2236/transactions.jsonl"]])
    continuous_rows = []
    for start in (row for row in cases if row.get("case") == "C04_started"):
        matching = [row for row in cases if row["source_file"] == start["source_file"]]
        end = next((row for row in matching if row.get("case") == "C04_completed"), None)
        cycles = [row for row in matching if row.get("case") == "C04_cycle"]
        aborted = next((row for row in matching if row.get("case") == "session_aborted"), None)
        latest = end or (cycles[-1] if cycles else {})
        continuous_rows.append([start["at"], end.get("at") if end else None, latest.get("elapsed_s"), len(cycles),
                                sum(row.get("passed") is True for row in cycles), 1 if aborted else 0, None,
                                "本轮操作者已确认可以配合监护", "完成" if end else "已中止" if aborted else "采集中",
                                start["source_file"]])
    sheet("连续运行", ["开始", "结束", "运动时长秒", "完成循环", "成功循环", "中止次数", "通信中断次数_未独立分类", "现场监护", "状态", "日志"],
          continuous_rows or [[None, None, None, None, None, None, None, "操作者表示可以配合", "尚未开始；基础运动已完成，等待现场接触测试安排", None]])

    backups = []
    for number, source in enumerate([
        ROOT / "host-pc/artifacts/20261204-215137/teach.db",
        ROOT / "teach-studio/artifacts/ui-20261204-215138-661580/teach.db",
        ROOT / "teach-studio/artifacts/paper-20261125/artifacts/paper-20261125/paper.db",
        FOLDER / "web_serial/teach.db",
    ], 1):
        if source.exists():
            backups.append(database_backup(source, target / f"database_{number:02}.db"))
    (target / "数据库校验.json").write_text(json.dumps(backups, ensure_ascii=False, indent=2), encoding="utf-8")
    sheet("数据库持久化", ["原库", "备份", "恢复副本", "完整性", "字段一致", "SHA256", "表摘要与计数"],
          [[b["source"], b["backup"], b["restored"], b["integrity_check"], b["fields_equal"], b["sha256"], b["tables"]] for b in backups])
    sheet("视觉测试", ["项目", "状态", "说明"], [["相机标定及独立测试点", "无本轮实测证据", "不填写视觉定位误差；当前操作链路为人工点位输入与拖动示教"]])

    for name, path in [
        ("历史正式试次", HISTORY / "正式实验证据/formal_trial_inventory.csv"),
        ("新版正式试次", HISTORY / "正式提交包/v1.6.1现场正式试次.csv"),
        ("历史七通道反馈", HISTORY / "双模态现场补测-20261126-1530/七通道逐点反馈.csv"),
        ("历史同任务核对", HISTORY / "双模态现场补测-20261126-1530/同任务配对核对.csv"),
    ]:
        records = csv_rows(path)
        if records:
            sheet(name, list(records[0]), [list(row.values()) for row in records])
    (target / "统计摘要.json").write_text(json.dumps({"generated_at": datetime.now().astimezone().isoformat(), "commit": code, "stats": stats}, ensure_ascii=False, indent=2), encoding="utf-8")
    tool_hashes = {str(path.relative_to(ROOT)): hashlib.sha256(path.read_bytes()).hexdigest()
                   for path in (ROOT / "test").glob("paper_*bench*") if path.is_file()}
    tool_hashes["test/paper_evidence_export.py"] = hashlib.sha256(Path(__file__).read_bytes()).hexdigest()
    (target / "采集工具校验.json").write_text(json.dumps(tool_hashes, ensure_ascii=False, indent=2), encoding="utf-8")
    book.save(target / "论文实机测试数据.xlsx")
    evidence = []
    for path in FOLDER.rglob("*"):
        if path.is_file() and target not in path.parents and path.suffix in (".jsonl", ".txt", ".md", ".json"):
            evidence.append({"path": str(path.relative_to(ROOT)), "bytes": path.stat().st_size,
                             "sha256": hashlib.sha256(path.read_bytes()).hexdigest()})
    (target / "证据索引.json").write_text(json.dumps(evidence, ensure_ascii=False, indent=2), encoding="utf-8")
    print(str(target), flush=True)
    print(json.dumps(stats, ensure_ascii=False, indent=2), flush=True)


if __name__ == "__main__":
    main()
