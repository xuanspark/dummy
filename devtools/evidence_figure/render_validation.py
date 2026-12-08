"""按指定行段绘制参数校验、重复提交拦截及历史软件测试合图。"""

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
BASE = Path("测试结果/论文实机补测-20261206/追加专项补测/页面专项-1112")
OUTPUT = ROOT / BASE / "图示"
WIDTH, HEIGHT = 3600, 3440
GAP, MARGIN = 28, 64
THIRD = (WIDTH - 2 * MARGIN - 2 * GAP) // 3
HALF = (WIDTH - 2 * MARGIN - GAP) // 2
TASK_ID = "33e5a1648297439ca1912198aef87ea7"
SOURCES = []
SELECTIONS = []


def read(relative):
    raw = (ROOT / relative).read_bytes()
    SOURCES.append({"file": relative.as_posix(), "sha256": hashlib.sha256(raw).hexdigest()})
    return raw.decode("utf-8-sig").splitlines()


def selected(lines, start, end, source):
    SELECTIONS.append({"file": source, "start": start, "end": end})
    output = []
    for number in range(start, end + 1):
        text = lines[number - 1]
        parts = drawing.wrap(text, drawing.PANEL_WIDTH - 145)
        output.extend([(str(number) if index == 0 else "", part) for index, part in enumerate(parts)])
    return output


def panel(x, y, height, title, subtitle, items, highlight, color):
    body_y = drawing.frame(x, y, height, title, subtitle, color)
    end = drawing.rows(x, body_y, items, highlight, numbered=True, color=color)
    assert end <= y + height - 15, (title, end, y + height)
    return end


def main():
    inputs = read(BASE / "input_cases.json")
    browsers = read(BASE / "browser_cases.json")
    tests = read(Path("teach-studio/backend/tests/test_api.py"))
    history = read(Path("teach-studio/docs/测试结果.md"))
    input_data = json.loads("\n".join(inputs))
    browser_data = json.loads("\n".join(browsers))
    selected_commands = ["#SETLIMIT 0 SPEED 1", "#SETLIMIT 8 SPEED 1", "#SETLIMIT 1 SPEED 31"]
    cases = [row for row in input_data["rows"] if row["command"] in selected_commands]
    assert len(cases) == 3
    assert all(row["response"]["status"] == 422 and row["unexpected_tx"] == [] and row["passed"] is True for row in cases)
    repeated = next(row for page in browser_data for row in page["results"] if row["case"] == "repeat_submit_verified_active")
    task = next(row for row in input_data["tasks"]["value"] if row["id"] == TASK_ID)
    assert repeated["first"]["value"]["task_id"] == repeated["state"]["value"]["active_task_id"] == task["id"]
    assert repeated["first"]["status"] == 202 and repeated["second"]["status"] == 422 and repeated["passed"] is True
    assert task["state"] == "succeeded" and task["progress"]["completed_points"] == 2
    assert input_data["final"]["value"]["state"] == "NORMAL"

    drawing.WIDTH, drawing.HEIGHT = WIDTH, HEIGHT
    drawing.CANVAS = Image.new("RGB", (WIDTH, HEIGHT), "white")
    drawing.DRAW = ImageDraw.Draw(drawing.CANVAS)
    drawing.PANEL_WIDTH = THIRD
    drawing.label(MARGIN, 28, "参数校验、设备反馈与重复提交拦截", size=54, bold=True)
    drawing.label(MARGIN, 105, "页面专项补测：2026-12-06　｜　指定行段逐行保留，软件用例与历史通过情况另列", size=29, color=drawing.MUTED)
    drawing.section(172, "（a）参数校验与设备反馈", "input_cases.json 第77—98、113—122、164—182行；时间字符串及字段原值保留。", drawing.BLUE)
    top, top_height = 280, 1030
    x0, x1, x2 = MARGIN, MARGIN + THIRD + GAP, MARGIN + 2 * (THIRD + GAP)
    highlights = ('"command"', '"status"', '"detail"', '"unexpected_tx"', '"passed"')
    panel(x0, top, top_height, "节点编号超限：0 / 8", "input_cases.json · 第77—98行", selected(inputs, 77, 98, "input_cases.json"), highlights, drawing.BLUE)
    end = panel(x1, top, top_height, "速度参数超限：SPEED 31", "input_cases.json · 第113—122行", selected(inputs, 113, 122, "input_cases.json"), highlights, drawing.BLUE)
    drawing.label(x1 + 28, end + 48, "三组输入均返回 HTTP 422。", size=29, color=drawing.BLUE, bold=True)
    drawing.label(x1 + 28, end + 111, "unexpected_tx 均为 []，passed 均为 true。", size=26, color=drawing.MUTED)
    drawing.label(x1 + 28, end + 173, "以上结论仅对应图中展示的三组输入。", size=27, color=drawing.MUTED)
    panel(x2, top, top_height, "设备最终反馈", "input_cases.json · 第164—182行", selected(inputs, 164, 182, "input_cases.json"), ('"simulation"', '"connected"', '"active"', '"fault"', '"queue"', '"state"'), drawing.BLUE)

    drawing.section(1350, "（b）活动任务重复提交拦截", f"同一任务编号：{TASK_ID}　｜　首次受理、活动任务、再次提交响应与最终结果关联核对", drawing.GREEN)
    middle, middle_height = 1458, 660
    panel(x0, middle, middle_height, "首次提交受理 · HTTP 202", "browser_cases.json · 第17—26行", selected(browsers, 17, 26, "browser_cases.json"), ('"case"', '"at"', '"status"', '"task_id"', '"message"'), drawing.GREEN)
    panel(x1, middle, middle_height, "活动任务与再次提交 · HTTP 422", "browser_cases.json · 第137—146行", selected(browsers, 137, 146, "browser_cases.json"), ('"active_task_id"', '"status"', '"detail"', '"passed"'), drawing.GREEN)
    panel(x2, middle, middle_height, "原任务最终完成 · succeeded", "input_cases.json · 第279—290行", selected(inputs, 279, 290, "input_cases.json"), ('"id"', '"state"', '"updated_at"', '"completed_points"', '"message"'), drawing.GREEN)

    drawing.section(2158, "辅助材料：软件用例与历史通过情况", "源码展示覆盖场景；历史36项通过来自既有报告，本次仅整理证据，未重新运行测试。", drawing.GRAY)
    drawing.PANEL_WIDTH = HALF
    support, support_height = 2266, 730
    panel(MARGIN, support, support_height, "示教互斥与参数校验用例", "teach-studio/backend/tests/test_api.py · 第37—49行", selected(tests, 37, 49, "teach-studio/backend/tests/test_api.py"), ('status_code == 422', '"joints_deg": [999'), drawing.GRAY)
    end = panel(MARGIN + HALF + GAP, support, support_height, "并发提交与取消用例", "teach-studio/backend/tests/test_api.py · 第74—81行", selected(tests, 74, 81, "teach-studio/backend/tests/test_api.py"), ('status_code == 422', '"canceled"'), drawing.GRAY)
    drawing.label(MARGIN + HALF + GAP + 28, end + 40, "该软件用例验证取消后的 canceled 状态。", size=28, color=drawing.GRAY)
    drawing.label(MARGIN + HALF + GAP + 28, end + 91, "上方页面补测原任务最终记录为 succeeded。", size=28, color=drawing.MUTED)
    assert end + 135 < support + support_height

    drawing.PANEL_WIDTH = WIDTH - 2 * MARGIN
    y = drawing.frame(MARGIN, 3032, 260, "历史报告原文 · 2026-11-24 本机验收", "teach-studio/docs/测试结果.md · 第46、56行", drawing.GRAY)
    history_rows = selected(history, 46, 46, "teach-studio/docs/测试结果.md") + selected(history, 56, 56, "teach-studio/docs/测试结果.md")
    y = drawing.rows(MARGIN, y, history_rows, numbered=True, color=drawing.GRAY)
    assert y <= 3292 - 10
    drawing.label(MARGIN, 3323, f"主证据目录：{BASE.as_posix()}/", size=25, color=drawing.MUTED)
    drawing.label(MARGIN, 3367, "长行仅为显示折行，续行不重复编号；所有指定行段均保留，原文件及测试结论未修改。", size=25, color=drawing.MUTED)

    OUTPUT.mkdir(parents=True, exist_ok=True)
    target = OUTPUT / "参数校验与重复提交拦截合图.png"
    drawing.CANVAS.save(target, dpi=(300, 300))
    unchanged = all(hashlib.sha256((ROOT / row["file"]).read_bytes()).hexdigest() == row["sha256"] for row in SOURCES)
    assert unchanged
    manifest = {
        "source_commit": subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip(),
        "sources": SOURCES, "source_unchanged": unchanged, "selections": SELECTIONS,
        "size": [WIDTH, HEIGHT], "dpi": 300, "task_id": TASK_ID,
        "image_sha256": hashlib.sha256(target.read_bytes()).hexdigest(),
        "checked": {"invalid_cases": len(cases), "all_http_422": True, "all_unexpected_tx_empty": True,
                    "all_passed": True, "first_http": 202, "second_http": 422,
                    "same_task_id": True, "final_state": task["state"], "completed_points": task["progress"]["completed_points"]},
    }
    (OUTPUT / "参数校验合图校验.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
        newline="\n",
    )
    print(json.dumps({"output": str(target), "size": [WIDTH, HEIGHT], "source_unchanged": unchanged, "checks": manifest["checked"]}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
