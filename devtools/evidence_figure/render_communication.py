"""绘制正文用通信异常耗时与状态年龄核验精简图，原件保持不变。"""

import hashlib
import json
from pathlib import Path
import sys

if not __package__:
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from devtools.evidence_figure import render_control_compact as drawing


ROOT = Path(__file__).resolve().parents[2]
BASE = Path("测试结果/第六章信息补全-20261207")
COMM = BASE / "通信异常耗时复测-2225"
LIVE = BASE / "最终实机验收-211609"
OUTPUT = ROOT / COMM / "图示"
SOURCES = []
EXCERPTS = []


def read(path, ranges):
    raw = (ROOT / path).read_bytes()
    lines = raw.decode("utf-8-sig").splitlines()
    SOURCES.append({"file": path.as_posix(), "sha256": hashlib.sha256(raw).hexdigest()})
    for start, end in ranges:
        EXCERPTS.append({"file": path.as_posix(), "start": start, "end": end, "text": lines[start - 1:end]})
    return lines


def panel(figure, y, title, numbers, rows, color):
    figure.text(38, y, title, size=40, color=color, bold=True)
    y += 56
    figure.rect(32, y - 5, 1536, 45, "#eaf0f5")
    columns = (48, 385, 635, 820, 1200)
    for x, value in zip(columns, ("记录时间（+08:00）", "阶段／命令", "HTTP", "客户端耗时/ms", "结果")):
        figure.text(x, y, value, size=30, bold=True)
    for index, number in enumerate(numbers):
        row = rows[number - 1]
        y += 48
        values = (row["at"].split("T")[1].split("+")[0],
                  ("恢复 " if index == 2 else "断流 ") + row["request"]["command"],
                  str(row["status"]), f'{row["elapsed_ms"]:.3f}', "确认完成" if index == 2 else "应答超时")
        for x, value in zip(columns, values):
            figure.text(x, y, value, size=31, color=color if index == 2 else drawing.INK)
    recovery = rows[numbers[2] - 1]["response"]
    figure.text(48, y + 50, f'恢复事务 {recovery["id"]}；应答：{recovery["lines"][0]}', size=30, color=color, bold=True)
    figure.text(48, y + 95, f'来源：http.jsonl 第{numbers[0]}、{numbers[1]}、{numbers[2]}行；响应内 elapsed_ms={recovery["elapsed_ms"]}，与客户端耗时分别记录。', size=29, color=drawing.MUTED)


def main():
    http = read(COMM / "http.jsonl", [(n, n) for n in (21, 23, 29, 48, 50, 57)])
    freshness = json.loads("\n".join(read(COMM / "live-freshness-checks.json", [(3, 8), (105, 120)])))
    websocket = json.loads("\n".join(read(LIVE / "F07-websocket-live.json", [(12, 35)])))
    fallback = json.loads("\n".join(read(LIVE / "F07-checks.json", [(2, 5)])))
    rows = [json.loads(line) for line in http]
    for numbers in ((21, 23, 29), (48, 50, 57)):
        selected = [rows[n - 1] for n in numbers]
        assert [row["status"] for row in selected] == [422, 422, 200]
        assert [row["request"]["command"] for row in selected] == ["#STATUS", "!STOP", "!STOP"]
        assert all(row["response"]["detail"] == "设备应答超时，结果待核对；未自动重发" for row in selected[:2])
        assert selected[2]["response"]["lines"] == ["Stop OK STATE:EMERGENCY_STOP"]
    assert freshness["cache_samples"] == 14 and freshness["after_4s_all_disconnected"] is True
    assert freshness["all_http_ok"] is True and freshness["manual_and_stop_timed_out"] is True
    assert fallback["http_fallback_count"] == 27
    assert all(fallback[key] is True for key in ("all_http_200", "ws_recovered", "same_serial_session"))
    events = websocket["events"][1:]
    assert [row["event"] for row in events] == ["close"] + ["blocked_reconnect"] * 4 + ["open"]
    drawing.OUTPUT = OUTPUT
    OUTPUT.mkdir(parents=True, exist_ok=True)

    figure = drawing.Figure(910)
    figure.text(38, 22, "通信断流与恢复：修复前后实测", size=43, bold=True)
    figure.text(38, 83, "2026-12-07｜关键字段摘录；POST /api/device/command；耗时保留三位小数", size=30, color=drawing.MUTED)
    panel(figure, 140, "（a）修复前断流与恢复", (21, 23, 29), rows, drawing.BLUE)
    panel(figure, 475, "（b）修复后断流与恢复", (48, 50, 57), rows, drawing.GREEN)
    figure.text(38, 823, "两版超时均提示：“设备应答超时，结果待核对；未自动重发”。", size=30, bold=True)
    figure.text(38, 868, "每版仅一轮记录；单次耗时差异不代表性能提升，HTTP耗时不等于物理停止时间。", size=29, color=drawing.MUTED)
    outputs = figure.save("通信断流前后正文精简图")

    final = freshness["final"]
    operation = final["operation"]
    figure = drawing.Figure(1260)
    figure.text(38, 22, "状态年龄与WebSocket恢复核验", size=43, bold=True)
    figure.text(38, 82, "两组独立记录｜状态年龄：22:28前后（+08:00）；WebSocket：13:50前后（UTC）", size=30, color=drawing.MUTED)
    figure.rect(32, 137, 1536, 51, "#eaf0f5")
    figure.text(48, 147, "（a）状态年龄核验 · live-freshness-checks.json 第3—8、105—120行", size=32, color=drawing.BLUE, bold=True)
    details = [
        f'缓存采样 {freshness["cache_samples"]} 次；all_http_ok=true；manual_and_stop_timed_out=true。',
        f'断流末次：设备年龄 {freshness["last_silent_device_age_ms"]} ms，ROS消息年龄 {freshness["last_silent_ros_age_ms"]} ms；after_4s_all_disconnected=true。',
        f'最终快照：status_age_ms={final["status_age_ms"]}；ros_status_age_ms={final["ros_status_age_ms"]}；requires_review=true。',
        f'操作：{operation["command"]}；state={operation["state"]}；request_id=null；elapsed_s={operation["elapsed_s"]}；error=null。',
        f'操作时间（+08:00）：{operation["started_at"][11:26]} → {operation["ended_at"][11:26]}。',
        f'hand_reference=false；runtime={final["runtime"]}；active_task_id=null。',
        f'log_session_id：{final["log_session_id"]}',
    ]
    for index, value in enumerate(details):
        figure.text(48, 211 + index * 45, value, size=30)
    figure.text(48, 540, "设备年龄与ROS消息年龄分开判断；HTTP查询成功不代表设备数据新鲜。", size=30, color=drawing.BLUE, bold=True)
    figure.rect(32, 604, 1536, 51, "#eaf0f5")
    figure.text(48, 614, "（b）WebSocket关闭、重连与HTTP备用查询", size=35, color=drawing.GREEN, bold=True)
    figure.text(48, 678, "时间（2026-12-07，UTC）", size=30, bold=True)
    figure.text(650, 678, "事件／结果", size=30, bold=True)
    for index, row in enumerate(events):
        y = 723 + index * 43
        figure.text(48, y, row["at"].split("T")[1], size=31)
        event = row["event"] + (f'（code={row["code"]}）' if "code" in row else "")
        figure.text(650, y, event, size=31, color=drawing.GREEN if row["event"] == "open" else drawing.INK)
    figure.text(48, 995, f'恢复地址：{events[-1]["url"]}', size=30)
    figure.text(48, 1041, "备用查询：27次；all_http_200=true；ws_recovered=true；same_serial_session=true。", size=30, bold=True)
    figure.text(48, 1090, "来源：F07-websocket-live.json 第12—35行；F07-checks.json 第2—5行。", size=30, color=drawing.MUTED)
    figure.text(48, 1135, "WebSocket两份原件位于“最终实机验收-211609”；状态年龄原件位于“通信异常耗时复测-2225”。", size=28, color=drawing.MUTED)
    figure.text(48, 1185, "操作快照与HTTP恢复请求的时间、编号口径分别保留，不视为同一事务；本次未重跑测试。", size=29, color=drawing.MUTED)
    outputs += figure.save("状态年龄与连接恢复正文精简图")
    assert all(hashlib.sha256((ROOT / item["file"]).read_bytes()).hexdigest() == item["sha256"] for item in SOURCES)
    manifest = {"sources": SOURCES, "excerpts": EXCERPTS, "source_unchanged": True,
                "excerpt_only": True, "elapsed_ms_decimals": 3, "recommended_width_cm": 16,
                "png_dpi": 508, "outputs": [{"file": path.name, "sha256": hashlib.sha256(path.read_bytes()).hexdigest()} for path in outputs]}
    (OUTPUT / "通信异常精简图校验.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(json.dumps({"files": len(outputs), "source_unchanged": True, "width_cm": 16, "height_cm": [9.1, 12.6]}))


if __name__ == "__main__":
    main()
