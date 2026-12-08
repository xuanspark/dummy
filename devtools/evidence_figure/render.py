"""将指定原始证据行绘制为一张带来源、行号和时区的高清图片。"""

import hashlib
import json
from pathlib import Path
import re
import subprocess

from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parents[2]
SOURCE_DIR = Path("测试结果/第六章信息补全-20261207/最终实机验收-211609")
SOURCE_REF = "5a05d5c7a5344430cac1533f9642c77def3afe7d"
OUTPUT = ROOT / SOURCE_DIR / "图示"
TASK_ID = "99e34b4b899842829d78cc7ed3d9cb51"
WIDTH = 3200
HEIGHT = 2490
MARGIN = 64
GAP = 36
PANEL_WIDTH = (WIDTH - 2 * MARGIN - GAP) // 2
CODE_SIZE = 28
LINE_HEIGHT = 39
INK = "#202b3b"
MUTED = "#56657a"
BLUE = "#164d86"
GREEN = "#216448"
FONT_DIR = Path("C:/Windows/Fonts")
CODE_FONT = ImageFont.truetype(str(FONT_DIR / "consola.ttf"), CODE_SIZE)
CHINESE_FONT = ImageFont.truetype(str(FONT_DIR / "msyh.ttc"), CODE_SIZE)
CANVAS = Image.new("RGB", (WIDTH, HEIGHT), "white")
DRAW = ImageDraw.Draw(CANVAS)


def font(size, bold=False):
    return ImageFont.truetype(str(FONT_DIR / ("msyhbd.ttc" if bold else "msyh.ttc")), size)


def label(position, text, size=30, fill=INK, bold=False):
    DRAW.text(position, text, font=font(size, bold), fill=fill)


def code_text(position, text, fill=INK):
    """按字形选择字体；文字来自原始行，不替换任何字符。"""
    x, y = position
    for part in re.findall(r"[\x00-\x7f]+|[^\x00-\x7f]+", text):
        selected = CODE_FONT if part.isascii() else CHINESE_FONT
        DRAW.text((x, y + CODE_SIZE), part, font=selected, fill=fill, anchor="ls")
        x += DRAW.textlength(part, font=selected)
    return x


def source(name):
    path = SOURCE_DIR / name
    archived = subprocess.check_output(["git", "show", f"{SOURCE_REF}:{path.as_posix()}"], cwd=ROOT)
    current = (ROOT / path).read_bytes()
    saved_text = archived.decode("utf-8-sig")
    current_text = current.decode("utf-8-sig")
    # 比较词法片段，保留重复键、字段顺序、数字写法和所有中文。
    pattern = r'"(?:[^"\\]|\\.)*"|[^\s]'
    assert re.findall(pattern, saved_text) == re.findall(pattern, current_text), name
    return {
        "file": path.as_posix(),
        "archive_sha256": hashlib.sha256(archived).hexdigest(),
        "current_sha256": hashlib.sha256(current).hexdigest(),
        "same_tokens": True,
        "lines": saved_text.splitlines(),
    }


def section(y, title, note, color):
    DRAW.rounded_rectangle((MARGIN, y, MARGIN + 9, y + 81), radius=4, fill=color)
    label((MARGIN + 28, y - 3), title, size=43, bold=True, fill=color)
    label((MARGIN + 29, y + 53), note, size=27, fill=MUTED)


def panel(x, y, height, title, subtitle, rows, highlight, color=BLUE):
    right = x + PANEL_WIDTH
    DRAW.rounded_rectangle((x, y, right, y + height), radius=15, fill="#fbfcfe", outline="#c5ceda", width=2)
    label((x + 24, y + 18), title, size=31, bold=True, fill=color)
    label((x + 24, y + 66), subtitle, size=26, fill=MUTED)
    DRAW.line((x + 1, y + 112, right - 1, y + 112), fill="#d3dce6", width=2)
    code_y = y + 132
    for index, (number, text) in enumerate(rows):
        row_y = code_y + index * LINE_HEIGHT
        assert row_y + LINE_HEIGHT <= y + height - 8
        if number is None:
            label((x + 118, row_y + 2), text, size=24, fill=MUTED)
            continue
        if number in highlight:
            DRAW.rectangle((x + 3, row_y - 1, right - 3, row_y + LINE_HEIGHT - 2), fill="#eaf2fb" if color == BLUE else "#eaf5ee")
        DRAW.text((x + 77, row_y + CODE_SIZE), str(number), font=CODE_FONT, fill="#7b8797", anchor="rs")
        # 保留原行缩进，单独显示原始行号，不插入注释或省略字段。
        end = code_text((x + 103, row_y), text)
        assert end < right - 20, f"原文第{number}行超出画布"
    return code_y + len(rows) * LINE_HEIGHT


def select(record, start, end):
    return [(index, record["lines"][index - 1]) for index in range(start, end + 1)]


def main():
    events = source("F05-action-events.json")
    checks = source("F05-F06-checks.json")
    left_rows = select(events, 3, 26)
    right_rows = select(events, 27, 45) + [(None, "…… 第46—67行未选取 ……")] + select(events, 68, 75)
    serial_rows = select(checks, 77, 90)
    result_rows = select(events, 883, 891)
    assert len(left_rows) + len(right_rows) - 1 == 51
    assert len(serial_rows) == 14 and len(result_rows) == 9
    assert TASK_ID in "\n".join(text for _, text in left_rows)
    assert "651315774" in "\n".join(text for _, text in right_rows)
    assert '"state": "succeeded"' in "\n".join(text for _, text in result_rows)

    label((MARGIN, 28), "任务调度、串口完成与程序终态", size=54, bold=True)
    label((MARGIN, 105), f"任务编号：{TASK_ID}    |    记录日期：2026-12-07", size=29, fill=MUTED)
    section(172, "（a）任务调度与单点执行", "ROS 事件时间：UTC（+00:00）　｜　保留程序级、驱动级 Action 标识及首条运动事务", BLUE)
    top = 280
    panel_height = 1250
    left_end = panel(MARGIN, top, panel_height, "程序级 Action 与任务调度", "F05-action-events.json · 第3—26行", left_rows, {4, 6, 7, 8, 14, 16, 20})
    label((MARGIN + 30, left_end + 39), "同一任务编号贯穿调度、驱动与结果记录。", size=27, fill=BLUE)
    label((MARGIN + 30, left_end + 86), "point_count = 1，loops = 2（单点执行两轮）。", size=27, fill=MUTED)
    panel(MARGIN + PANEL_WIDTH + GAP, top, panel_height, "驱动级 Action 与首条运动事务", "F05-action-events.json · 第27—45、68—75行", right_rows, {29, 31, 32, 33, 69, 71, 73, 74})

    section(1570, "（b）串口完成与任务结果", "左：串口日志时间（UTC+8），关联复核记录　｜　右：ROS 事件时间（UTC），程序终态", GREEN)
    bottom = 1678
    panel(MARGIN, bottom, 690, "串口完成应答 · 关联复核记录", "F05-F06-checks.json · 第77—90行 · UTC+8", serial_rows, {77, 79, 80, 82, 85, 87, 88, 90}, GREEN)
    right_x = MARGIN + PANEL_WIDTH + GAP
    end = panel(right_x, bottom, 690, "程序执行完成 · ROS 事件记录", "F05-action-events.json · 第883—891行 · UTC", result_rows, {884, 886, 887, 888, 889, 890, 891}, GREEN)
    label((right_x + 27, end + 27), "时区换算：14:01:26.314161 UTC", size=27, fill=GREEN)
    label((right_x + 27, end + 71), "＝北京时间 22:01:26.314161（UTC+8）", size=27, fill=GREEN)
    label((right_x + 27, end + 119), "串口完成应答与程序终态分属两类时间记录。", size=26, fill=MUTED)

    label((MARGIN, 2400), f"来源目录：{SOURCE_DIR.as_posix()}/", size=25, fill=MUTED)
    label((MARGIN, 2443), "所选原文逐行呈现；行号以 5a05d5c 存档为准，已核对与当前文件仅排版不同。", size=25, fill=MUTED)

    OUTPUT.mkdir(parents=True, exist_ok=True)
    target = OUTPUT / "任务调度与串口完成合图.png"
    CANVAS.save(target, dpi=(300, 300))
    manifest = {
        "source_ref": SOURCE_REF,
        "size": [WIDTH, HEIGHT],
        "dpi": 300,
        "image_sha256": hashlib.sha256(target.read_bytes()).hexdigest(),
        "task_id": TASK_ID,
        "sources": [{key: value for key, value in item.items() if key != "lines"} for item in (events, checks)],
        "selections": {"a": [["F05-action-events.json", 3, 45], ["F05-action-events.json", 68, 75]],
                       "b": [["F05-F06-checks.json", 77, 90], ["F05-action-events.json", 883, 891]]},
        "source_unchanged": all(hashlib.sha256((ROOT / item["file"]).read_bytes()).hexdigest() == item["current_sha256"] for item in (events, checks)),
    }
    assert manifest["source_unchanged"]
    (OUTPUT / "合图校验.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"output": str(target), **manifest}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
