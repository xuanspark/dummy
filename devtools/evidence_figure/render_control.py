"""绘制暂停恢复与软件急停恢复证据，保留指定原文和原件。"""

import hashlib
import json
from pathlib import Path
import subprocess
import sys

from PIL import Image, ImageDraw

if not __package__:
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from devtools.evidence_figure import render_status as drawing


ROOT = Path(__file__).resolve().parents[2]
BASE = Path("测试结果/论文实机补测-20261206/追加专项补测")
SOURCE = BASE / "控制专项复测-1111/cases.jsonl"
OUTPUT = ROOT / BASE / "控制专项复测-1111/图示"
WIDTH, MARGIN, GAP = 3600, 64, 32
HALF = (WIDTH - MARGIN * 2 - GAP) // 2
FULL = WIDTH - MARGIN * 2
SOURCES = []
SELECTIONS = []


def read(path):
    raw = (ROOT / path).read_bytes()
    SOURCES.append({"file": path.as_posix(), "sha256": hashlib.sha256(raw).hexdigest()})
    return raw.decode("utf-8-sig").splitlines()


def excerpt(lines, start, end, path, width):
    SELECTIONS.append({"file": path.as_posix(), "start": start, "end": end})
    result = []
    for number in range(start, end + 1):
        original = lines[number - 1]
        pending = original
        parts = []
        while pending:
            first = drawing.wrap(pending, width - 145)[0]
            if len(first) < len(pending) and " " in first:
                first = first[:first.rfind(" ") + 1]
            parts.append(first)
            pending = pending[len(first):]
        if not parts:
            parts = [""]
        assert "".join(parts) == original
        result.extend((str(number) if index == 0 else "", part) for index, part in enumerate(parts))
    return result


def height(items):
    return 160 + len(items) * drawing.LINE_HEIGHT


def panel(x, y, width, box_height, title, subtitle, items, color):
    drawing.PANEL_WIDTH = width
    top = drawing.frame(x, y, box_height, title, subtitle, color)
    bottom = drawing.rows(x, top, items, ('"at"', '"request"', '"current_request"',
        '"queued_request"', '"case_passed"', '"suite_passed"', '"state"'), True, color)
    assert bottom <= y + box_height - 20


def main():
    cases = read(SOURCE)
    follow_path = BASE / "本轮续测说明.md"
    gateway_path = Path("teach-studio/backend/tests/test_ros_gateway.py")
    store_path = Path("teach-studio/backend/tests/test_store.py")
    history_path = Path("teach-studio/docs/测试结果.md")
    follow, gateway, store, history = [read(path) for path in (follow_path, gateway_path, store_path, history_path)]
    records = [json.loads(line) for line in cases]
    for start, state, current, queued in ((3, "PAUSED", 96526644, 96526645), (10, "EMERGENCY_STOP", 96526656, 96526657)):
        group = records[start - 1:start + 5]
        assert group[0]["event"] == "case_start"
        assert group[2]["observed"]["state"] == state
        assert group[4]["observed"]["state"] == "NORMAL"
        assert group[5]["event"] == "case_passed"
        assert group[5]["current_request"] == current and group[5]["queued_request"] == queued
        assert all(row["at"].endswith("+08:00") for row in group)
    assert records[30]["event"] == "suite_passed" and records[30]["cases"] == 4

    left = excerpt(cases, 3, 8, SOURCE, HALF)
    right = excerpt(cases, 10, 15, SOURCE, HALF)
    summary = excerpt(cases, 31, 31, SOURCE, FULL)
    follow_rows = excerpt(follow, 31, 33, follow_path, FULL)
    gateway_rows = excerpt(gateway, 58, 75, gateway_path, HALF)
    store_rows = excerpt(store, 45, 54, store_path, HALF)
    history_rows = excerpt(history, 11, 13, history_path, FULL)
    history_rows += excerpt(history, 46, 46, history_path, FULL)
    history_rows += excerpt(history, 56, 56, history_path, FULL)

    main_y = 176
    main_height = max(height(left), height(right))
    summary_y = main_y + main_height + 100
    follow_y = summary_y + height(summary) + 38
    software_y = follow_y + height(follow_rows) + 115
    software_height = max(height(gateway_rows), height(store_rows))
    history_y = software_y + software_height + 38
    total_height = history_y + height(history_rows) + 150
    drawing.WIDTH, drawing.HEIGHT = WIDTH, total_height
    drawing.CANVAS = Image.new("RGB", (WIDTH, total_height), "white")
    drawing.DRAW = ImageDraw.Draw(drawing.CANVAS)
    drawing.label(MARGIN, 26, "暂停与恢复、软件急停与恢复", size=54, bold=True)
    drawing.label(MARGIN, 104, "实机记录：2026-12-06　｜　时间保留原始 +08:00 时区；JSONL 原文仅显示折行", size=29, color=drawing.MUTED)
    panel(MARGIN, main_y, HALF, main_height, "（a）暂停与恢复", "cases.jsonl 第3—8行 · 时间、状态、事务编号与通过标记", left, drawing.BLUE)
    panel(MARGIN + HALF + GAP, main_y, HALF, main_height, "（b）软件急停与恢复", "cases.jsonl 第10—15行 · 时间、状态、事务编号与通过标记", right, drawing.GREEN)
    drawing.label(MARGIN, main_y + main_height + 24, "软件急停原件注明：编码器回读稳定性，不代表物理停止距离或停止时间。", size=28, color=drawing.MUTED)
    panel(MARGIN, summary_y, FULL, height(summary), "整组汇总 · 4项测试通过", "cases.jsonl 第31行 · 汇总覆盖整组4项，以上两幅子图展示其中2项", summary, drawing.GRAY)
    panel(MARGIN, follow_y, FULL, height(follow_rows), "后续请求记录 · 独立的受控网络中断与重连", "本轮续测说明.md 第31—33行 · 时间及任务编号原样保留，不与上述控制专项混同", follow_rows, drawing.GRAY)
    drawing.label(MARGIN, software_y - 76, "软件用例与历史通过记录（辅助材料；本次未重新运行测试）", size=34, color=drawing.GRAY, bold=True)
    panel(MARGIN, software_y, HALF, software_height, "ROS任务控制与互斥用例", "teach-studio/backend/tests/test_ros_gateway.py 第58—75行", gateway_rows, drawing.GRAY)
    panel(MARGIN + HALF + GAP, software_y, HALF, software_height, "重启恢复与终态保护用例", "teach-studio/backend/tests/test_store.py 第45—54行", store_rows, drawing.GRAY)
    panel(MARGIN, history_y, FULL, height(history_rows), "历史通过记录 · 软件范围", "测试结果.md 第11—13行：2026-11-25 ROS节点＋机械臂模拟器；第46、56行：2026-11-24本机模拟验证", history_rows, drawing.GRAY)
    drawing.label(MARGIN, total_height - 111, f"主证据：{SOURCE.as_posix()}", size=25, color=drawing.MUTED)
    drawing.label(MARGIN, total_height - 63, "原件未修改；保留指定行段全部字符，续行不重复编号。辅助软件证据不替代实机测量。", size=26, color=drawing.MUTED)

    OUTPUT.mkdir(parents=True, exist_ok=True)
    target = OUTPUT / "暂停恢复与软件急停恢复合图.png"
    drawing.CANVAS.save(target, dpi=(300, 300))
    # 另存两个独立子图，便于正文后并排或分段插入。
    for name, x in (("暂停与恢复子图.png", MARGIN), ("软件急停与恢复子图.png", MARGIN + HALF + GAP)):
        drawing.CANVAS.crop((x - 12, main_y - 12, x + HALF + 12, main_y + main_height + 12)).save(OUTPUT / name, dpi=(300, 300))
    assert all(hashlib.sha256((ROOT / item["file"]).read_bytes()).hexdigest() == item["sha256"] for item in SOURCES)
    manifest = {
        "source_commit": subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip(),
        "sources": SOURCES, "selections": SELECTIONS, "source_unchanged": True,
        "size": [WIDTH, total_height], "dpi": 300,
        "checks": {"pause_current_request": 96526644, "pause_queued_request": 96526645,
                   "estop_current_request": 96526656, "estop_queued_request": 96526657,
                   "both_case_passed": True, "suite_cases": 4},
        "outputs": [{"file": path.name, "sha256": hashlib.sha256(path.read_bytes()).hexdigest()}
                    for path in (target, OUTPUT / "暂停与恢复子图.png", OUTPUT / "软件急停与恢复子图.png")],
    }
    (OUTPUT / "控制专项合图校验.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(json.dumps({"size": manifest["size"], "source_unchanged": True, "checks": manifest["checks"]}))


if __name__ == "__main__":
    main()
