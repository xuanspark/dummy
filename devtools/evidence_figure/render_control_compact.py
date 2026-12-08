"""生成适合正文页宽的证据摘录图，同时输出高清位图与矢量图。"""

import hashlib
import html
import json
from pathlib import Path
import sys

from PIL import Image, ImageDraw, ImageFont

if not __package__:
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from devtools.evidence_figure import render_control as source


WIDTH, SCALE = 1600, 2
OUTPUT = source.OUTPUT
INK, MUTED, BLUE, GREEN = "#172331", "#4b5968", "#174c80", "#216448"
FONTS = Path("C:/Windows/Fonts")


class Figure:
    def __init__(self, height):
        self.height = height
        self.image = Image.new("RGB", (WIDTH * SCALE, height * SCALE), "white")
        self.draw = ImageDraw.Draw(self.image)
        self.svg = [f'<svg xmlns="http://www.w3.org/2000/svg" width="160mm" height="{height / 10}mm" viewBox="0 0 {WIDTH} {height}">', '<rect width="100%" height="100%" fill="white"/>']

    def text(self, x, y, value, size=32, color=INK, bold=False):
        font = ImageFont.truetype(str(FONTS / ("msyhbd.ttc" if bold else "msyh.ttc")), size * SCALE)
        assert self.draw.textlength(value, font=font) <= (WIDTH - x - 25) * SCALE, value
        self.draw.text((x * SCALE, y * SCALE), value, font=font, fill=color, anchor="lt")
        self.svg.append(f'<text x="{x}" y="{y + size * 0.88}" font-family="Microsoft YaHei, Noto Sans CJK SC, sans-serif" font-size="{size}" font-weight="{700 if bold else 400}" fill="{color}">{html.escape(value)}</text>')

    def rect(self, x, y, width, height, color):
        self.draw.rectangle((x * SCALE, y * SCALE, (x + width) * SCALE, (y + height) * SCALE), fill=color)
        self.svg.append(f'<rect x="{x}" y="{y}" width="{width}" height="{height}" fill="{color}"/>')

    def save(self, name):
        png, svg = OUTPUT / f"{name}.png", OUTPUT / f"{name}.svg"
        self.image.save(png, dpi=(508, 508))
        svg.write_text("\n".join(self.svg + ["</svg>"]) + "\n", encoding="utf-8", newline="\n")
        return [png, svg]


def control_panel(figure, y, title, starts, records, color):
    figure.text(38, y, title, size=40, color=color, bold=True)
    y += 54
    columns = (48, 370, 540, 910, 1370)
    figure.rect(32, y - 5, 1536, 44, "#eaf0f5")
    for x, value in zip(columns, ("时间（+08:00）", "场景", "状态／事件", "事务编号", "活动/队列")):
        figure.text(x, y, value, size=30, bold=True)
    y += 44
    for start, scene in zip(starts, ("运动中", "HOME中")):
        for offset in (1, 2, 4, 5):
            row = records[start - 1 + offset]
            stamp = row["at"].split("T")[1].split("+")[0]
            figure.rect(32, y - 4, 1536, 43, "#f5f8fb" if scene == "运动中" else "#ffffff")
            event = row.get("observed", {}).get("state", row["event"])
            if offset == 5:
                transaction = f'{row["current_request"]}/{row["queued_request"]}'
                flags = "—"
            else:
                transaction = str(row["request"])
                flags = f'{row["observed"]["active"]}/{row["observed"]["queue"]}'
            for x, value in zip(columns, (stamp, scene if offset == 1 else "", event, transaction, flags)):
                figure.text(x, y, value, size=30, color=color if offset in (2, 5) else INK, bold=offset == 5)
            y += 43
    return y


def main():
    source.SOURCES.clear()
    cases = source.read(source.SOURCE)
    follow_path = source.BASE / "本轮续测说明.md"
    follow = source.read(follow_path)
    gateway = source.read(Path("teach-studio/backend/tests/test_ros_gateway.py"))
    store = source.read(Path("teach-studio/backend/tests/test_store.py"))
    records = [json.loads(line) for line in cases]
    assert all(records[index]["event"] == "case_passed" for index in (7, 14, 21, 28))
    assert records[30]["event"] == "suite_passed" and records[30]["cases"] == 4
    assert '"stopped"' in gateway[57] and '"canceled"' in gateway[57]
    assert '"running"' in store[52] and '"interrupted"' in store[53]
    failed_id, new_id = "986b47c93ea04a2dbba85d48bcc20b12", "4485222f59fd482bae3a2db0bbff0b96"
    assert failed_id in follow[30] and new_id in follow[32] and "两次脚本异常" in follow[34]

    figure = Figure(1130)
    figure.text(38, 22, "暂停与软件急停恢复：四项实测摘录", size=43, bold=True)
    figure.text(38, 80, "2026-12-06｜保留关键字段；完整日志见原件 cases.jsonl 第3—31行", size=30, color=MUTED)
    control_panel(figure, 134, "（a）暂停与恢复", (3, 17), records, BLUE)
    control_panel(figure, 589, "（b）软件急停与恢复", (10, 24), records, GREEN)
    figure.text(38, 1032, "汇总 11:11:10.050961：suite_passed，cases=4（第31行）。", size=30, bold=True)
    figure.text(38, 1078, "通过行事务为“当前/排队”；急停回读稳定性不代表物理停止时间或距离。", size=30, color=MUTED)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    outputs = figure.save("控制专项正文精简图")

    figure = Figure(1000)
    figure.text(38, 22, "任务终态、后续请求与软件恢复核验", size=43, bold=True)
    figure.text(38, 82, "关键事实摘录｜2026-12-06续测记录与软件用例分别列示", size=30, color=MUTED)
    figure.rect(32, 135, 1536, 52, "#eaf0f5")
    figure.text(48, 145, "（a）实测续测记录：原任务失败后，新请求独立完成", size=35, color=BLUE, bold=True)
    rows = [
        (210, "11:29:04", "受控网络中断；STOP应答为 EMERGENCY_STOP。"),
        (257, "原任务", f"{failed_id}：失败，完成点数0。"),
        (316, "11:29:41", "串口读回急停；受控RESUME后设备事务完成，再回HOME。"),
        (375, "11:33:29", "重连后设备正常；原失败任务仍为 failed，未自动重放。"),
        (422, "新任务", new_id),
        (469, "11:33:53", "新任务成功完成两点；11:34:07完成REST失能。"),
    ]
    for y, stamp, value in rows:
        figure.text(48, y, stamp, size=32, bold=True)
        figure.text(270, y, value, size=32)
    figure.text(48, 526, "来源：本轮续测说明.md 第31—35行；保留两次脚本异常，不表述为全程无异常。", size=30, color=MUTED)
    figure.rect(32, 590, 1536, 52, "#eaf0f5")
    figure.text(48, 600, "（b）软件用例：任务终态、重启与迟到状态更新保护", size=35, color=GREEN, bold=True)
    figure.text(48, 670, "ROS控制：pause → paused；resume → dwelling；stop/cancel → stopped/canceled。", size=30)
    figure.text(48, 718, "重启恢复：未完成任务 → interrupted；已完成任务保持 succeeded。", size=32)
    figure.text(48, 766, "后续写入 running，任务仍为 interrupted（Store层状态更新保护）。", size=32)
    figure.text(48, 826, "来源：test_ros_gateway.py 第58—75行；test_store.py 第45—54行。", size=30, color=MUTED)
    figure.text(48, 874, "均位于 teach-studio/backend/tests/；本次未重新运行测试。", size=30, color=MUTED)
    figure.text(48, 933, "设备恢复与任务终态分别判断；软件用例不替代ROS／串口迟到报文实机验证。", size=30, color=MUTED)
    outputs += figure.save("任务终态正文精简图")
    assert all(hashlib.sha256((source.ROOT / item["file"]).read_bytes()).hexdigest() == item["sha256"] for item in source.SOURCES)
    manifest = {"sources": source.SOURCES, "source_unchanged": True, "excerpt_only": True,
                "recommended_width_cm": 16, "png_dpi": 508,
                "outputs": [{"file": path.name, "sha256": hashlib.sha256(path.read_bytes()).hexdigest()} for path in outputs]}
    (OUTPUT / "正文精简图校验.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(json.dumps({"files": len(outputs), "source_unchanged": True, "width_cm": 16}))


if __name__ == "__main__":
    main()
