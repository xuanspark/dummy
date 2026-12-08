"""绘制页面状态、持久化核验及辅助软件测试证据，保留原件。"""

import hashlib
import json
from pathlib import Path
import re
import subprocess

from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parents[2]
BASE = Path("测试结果/第六章信息补全-20261207/最终实机验收-211609")
OUTPUT = ROOT / BASE / "图示"
WIDTH, HEIGHT = 3200, 3280
MARGIN, GAP = 64, 36
PANEL_WIDTH = (WIDTH - 2 * MARGIN - GAP) // 2
RIGHT = MARGIN + PANEL_WIDTH + GAP
FONT_DIR = Path("C:/Windows/Fonts")
INK, MUTED = "#202b3b", "#56657a"
BLUE, GREEN, GRAY = "#164d86", "#216448", "#49566b"
CODE_SIZE, LINE_HEIGHT = 28, 39
CODE_FONT = ImageFont.truetype(str(FONT_DIR / "consola.ttf"), CODE_SIZE)
CHINESE_FONT = ImageFont.truetype(str(FONT_DIR / "msyh.ttc"), CODE_SIZE)
CANVAS = Image.new("RGB", (WIDTH, HEIGHT), "white")
DRAW = ImageDraw.Draw(CANVAS)
SOURCES = []


def font(size, bold=False):
    return ImageFont.truetype(str(FONT_DIR / ("msyhbd.ttc" if bold else "msyh.ttc")), size)


def label(x, y, text, size=28, color=INK, bold=False):
    selected = font(size, bold)
    assert x + DRAW.textlength(text, font=selected) <= WIDTH - 30
    DRAW.text((x, y), text, font=selected, fill=color)


def mixed_width(text):
    return sum(DRAW.textlength(part, font=CODE_FONT if part.isascii() else CHINESE_FONT)
               for part in re.findall(r"[\x00-\x7f]+|[^\x00-\x7f]+", text))


def code(x, y, text):
    for part in re.findall(r"[\x00-\x7f]+|[^\x00-\x7f]+", text):
        selected = CODE_FONT if part.isascii() else CHINESE_FONT
        DRAW.text((x, y + CODE_SIZE), part, font=selected, fill=INK, anchor="ls")
        x += DRAW.textlength(part, font=selected)


def read(relative):
    raw = (ROOT / relative).read_bytes()
    SOURCES.append({"file": relative.as_posix(), "sha256": hashlib.sha256(raw).hexdigest()})
    return raw.decode("utf-8-sig").splitlines()


def section(y, title, note, color):
    DRAW.rounded_rectangle((MARGIN, y, MARGIN + 9, y + 81), radius=4, fill=color)
    label(MARGIN + 28, y - 3, title, size=43, color=color, bold=True)
    label(MARGIN + 29, y + 53, note, size=27, color=MUTED)


def frame(x, y, height, title, subtitle, color):
    DRAW.rounded_rectangle((x, y, x + PANEL_WIDTH, y + height), radius=15, fill="#fbfcfe", outline="#c5ceda", width=2)
    label(x + 24, y + 18, title, size=31, color=color, bold=True)
    label(x + 24, y + 66, subtitle, size=25, color=MUTED)
    DRAW.line((x + 1, y + 112, x + PANEL_WIDTH - 1, y + 112), fill="#d3dce6", width=2)
    return y + 132


def rows(x, y, items, highlight=(), numbered=False, color=BLUE):
    for number, text in items:
        if any(key in text for key in highlight):
            DRAW.rectangle((x + 3, y - 1, x + PANEL_WIDTH - 3, y + LINE_HEIGHT - 2), fill="#eaf2fb" if color == BLUE else "#eaf5ee")
        start = x + (103 if numbered else 28)
        if numbered:
            DRAW.text((x + 77, y + CODE_SIZE), str(number), font=CODE_FONT, fill="#7b8797", anchor="rs")
        assert mixed_width(text) <= x + PANEL_WIDTH - start - 24
        code(start, y, text)
        y += LINE_HEIGHT
    return y


def json_rows(value):
    return [(None, line) for line in json.dumps(value, ensure_ascii=False, indent=2).splitlines()]


def wrap(text, width):
    """只改变图中文字的显示换行，保持原文逐字一致。"""
    parts = []
    pending = ""
    for char in text:
        if pending and mixed_width(pending + char) > width:
            parts.append(pending)
            pending = ""
        pending += char
    parts.append(pending)
    assert "".join(parts) == text
    return parts


def main():
    replay_lines = read(BASE / "F05-replay-page.txt")
    review_lines = read(BASE / "final-review.json")
    saved_lines = read(BASE / "F04-saved-program.txt")
    history_lines = read(Path("teach-studio/docs/测试结果.md"))
    regression = json.loads("\n".join(read(Path("测试结果/上位机软件回归-20261207/提示栏回归结果.json"))))
    replay = json.loads(replay_lines[2])
    review = json.loads("\n".join(review_lines))
    saved = json.loads(saved_lines[2])
    task = replay["tasks"][0]
    assert task["id"] == review["database_task_id"] == "99e34b4b899842829d78cc7ed3d9cb51"
    assert saved["program"]["revision"] == 2 and review["database_program_snapshot_revision"] == 3
    status_keys = ["simulation", "connected", "enabled", "homed", "active", "fault", "queue", "state", "runtime", "active_task_id", "port_open", "requires_review"]
    status = {key: replay["status"][key] for key in status_keys}
    snippets = ["WebSocket已连接", "已保存", "执行完成", "1 个点位 · 2 轮"]
    assert all(text in replay["text"] for text in snippets)

    label(MARGIN, 28, "页面与后端状态、持久化核验", size=54, bold=True)
    label(MARGIN, 105, f"任务编号：{task['id']}    |    主证据与辅助材料分别标注", size=29, color=MUTED)
    section(172, "（a）页面与后端状态", f"F05-replay-page.txt 第3行 · 关键字段摘录 · 采集时间：{replay['time']}（UTC）", BLUE)
    top, top_height = 280, 820
    y = frame(MARGIN, top, top_height, "任务记录 · tasks[0]", "原文第3行展开；保留任务状态、运行模式及执行进度", BLUE)
    y = rows(MARGIN, y, json_rows(task), ('"id"', '"state"', '"runtime"', '"message"', '"completed_points"'))
    label(MARGIN + 28, y + 28, "页面 text 字段中的提示（非连续摘录）", size=27, color=BLUE, bold=True)
    label(MARGIN + 28, y + 77, "「WebSocket已连接」 「已保存」 「执行完成」", size=28, color=BLUE)
    label(MARGIN + 28, y + 124, "「1 个点位 · 2 轮」", size=28, color=BLUE)
    assert y + 168 < top + top_height
    y = frame(RIGHT, top, top_height, "后端设备状态 · status", "原文第3行关键字段；未展示的字段仍保留在原件", BLUE)
    y = rows(RIGHT, y, json_rows(status), ('"simulation"', '"connected"', '"fault"', '"state"', '"runtime"', '"active_task_id"'))
    label(RIGHT + 28, y + 30, "页面任务状态与后端状态来自同一份采集记录。", size=27, color=MUTED)

    section(1140, "（b）持久化核验", f"final-review.json 第5—8行 · 核验时间（原件第2行）：{review['at']}", GREEN)
    bottom, bottom_height = 1248, 890
    y = frame(MARGIN, bottom, bottom_height, "数据库完整性与任务关联", "final-review.json · 第5—8行原文", GREEN)
    y = rows(MARGIN, y, [(i, review_lines[i - 1]) for i in range(5, 9)], ('"database_', '"task_and_actions_match"'), True, GREEN)
    label(MARGIN + 28, y + 47, "页面任务与数据库任务使用同一编号", size=28, color=GREEN, bold=True)
    label(MARGIN + 28, y + 105, "任务快照 revision = 3", size=30, color=GREEN, bold=True)
    label(MARGIN + 28, y + 184, "关联读回原件记录的是 revision = 2。", size=28, color=MUTED)
    label(MARGIN + 28, y + 238, "两个版本属于不同时间点，分别保留原始记录。", size=28, color=MUTED)
    label(MARGIN + 28, y + 321, "读回采集：2026-12-07 13:58:01.886 UTC", size=27, color=MUTED)
    label(MARGIN + 28, y + 371, "对应北京时间：2026-12-07 21:58:01.886", size=27, color=MUTED)
    label(MARGIN + 28, y + 450, "本图展示保存后的读回与最终持久化核验记录。", size=27, color=GREEN)

    program = saved["program"]
    point = program["points"][0]
    point_keys = ["joints_deg", "hand_action", "hand_percent", "speed", "dwell_ms"]
    selected_program = {"time": saved["time"], "program": {key: program[key] for key in ("id", "name", "revision")}}
    selected_program["program"]["points"] = [{key: point[key] for key in point_keys}]
    # 数组在显示时收为一行；字段和值由原件读取，省略项在说明中列出。
    program_text = json.dumps(selected_program, ensure_ascii=False, indent=2)
    array_text = json.dumps(point["joints_deg"], ensure_ascii=False)
    array_start = program_text.index('"joints_deg": ') + len('"joints_deg": ')
    array_end = program_text.index("]", array_start) + 1
    program_text = program_text[:array_start] + array_text + program_text[array_end:]
    assert json.loads(program_text) == selected_program
    y = frame(RIGHT, bottom, bottom_height, "程序读回 · 关联原件", "F04-saved-program.txt 第3行 · 关键字段摘录 · UTC", GREEN)
    y = rows(RIGHT, y, [(None, line) for line in program_text.splitlines()], ('"time"', '"id"', '"name"', '"revision"', '"joints_deg"'), color=GREEN)
    assert y < bottom + bottom_height - 20

    section(2180, "辅助核验材料", "历史软件测试与隔离接口提示回归分别列示；保留各自测试范围及原件中的限制说明。", GRAY)
    support, support_height = 2288, 810
    y = frame(MARGIN, support, support_height, "历史软件测试 · 原文摘录", "teach-studio/docs/测试结果.md · 第56—62行", GRAY)
    history_rows = []
    for number in range(56, 63):
        text = history_lines[number - 1]
        parts = wrap(text, PANEL_WIDTH - 145)
        history_rows.extend([(str(number) if index == 0 else "", part) for index, part in enumerate(parts)])
    y = rows(MARGIN, y, history_rows, numbered=True)
    assert y <= support + support_height - 15

    y = frame(RIGHT, support, support_height, "提示回归 · 独立软件验收", "测试结果/上位机软件回归-20261207/提示栏回归结果.json", GRAY)
    summary = {key: regression[key] for key in ("date", "baseline", "versions", "kind", "errors", "onlyReads")}
    y = rows(RIGHT, y, json_rows(summary), ('"kind"', '"errors"', '"onlyReads"'), color=GRAY)
    label(RIGHT + 28, y + 23, "逐项计数汇总（由原件 checks / failed 计算）", size=27, color=GRAY, bold=True)
    counts = []
    for index, item in enumerate(regression["results"]):
        passed = sum(value is True for value in item["checks"].values())
        total = len(item["checks"])
        counts.append({"edition": item["edition"], "passed": passed, "total": total, "failed": item["failed"]})
        label(RIGHT + 28, y + 77 + index * 49, f"{item['edition']}：{passed}/{total} 项通过，failed = {json.dumps(item['failed'])}", size=29, color=GRAY)
    label(RIGHT + 28, y + 184, "该记录的验收类型为“隔离接口软件页面验收”。", size=27, color=MUTED)
    assert y + 230 <= support + support_height

    label(MARGIN, 3130, f"主证据目录：{BASE.as_posix()}/", size=25, color=MUTED)
    label(MARGIN, 3174, "长JSON仅展示已标明的关键字段；历史软件模拟输出、提示回归与本次任务记录按来源区分。", size=25, color=MUTED)
    label(MARGIN, 3218, "原件内容未修改；来源哈希、选择字段与辅助统计见配套校验文件。", size=25, color=MUTED)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    target = OUTPUT / "页面状态与持久化核验合图.png"
    CANVAS.save(target, dpi=(300, 300))
    unchanged = all(hashlib.sha256((ROOT / row["file"]).read_bytes()).hexdigest() == row["sha256"] for row in SOURCES)
    assert unchanged
    manifest = {
        "source_commit": subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip(),
        "sources": SOURCES, "source_unchanged": unchanged, "size": [WIDTH, HEIGHT], "dpi": 300,
        "image_sha256": hashlib.sha256(target.read_bytes()).hexdigest(),
        "selections": {"replay_line": 3, "replay_paths": ["time", "tasks[0]", *["status." + key for key in status_keys], "text"],
                       "review_lines": [5, 8], "review_time_line": 2, "saved_line": 3, "saved_selected": selected_program,
                       "history_lines": [56, 62], "regression_summary": counts},
    }
    (OUTPUT / "页面状态合图校验.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"output": str(target), "size": [WIDTH, HEIGHT], "source_unchanged": unchanged, "regression": counts}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
