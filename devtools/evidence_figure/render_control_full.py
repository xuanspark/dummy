"""绘制完整控制专项、任务终态和软件恢复证据，保留之前的图片。"""

import hashlib
import json
from pathlib import Path
import subprocess
import sys

from PIL import Image, ImageDraw

if not __package__:
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from devtools.evidence_figure import render_control as source


drawing = source.drawing
ROOT, BASE, OUTPUT = source.ROOT, source.BASE, source.OUTPUT
WIDTH, MARGIN, GAP, HALF, FULL = source.WIDTH, source.MARGIN, source.GAP, source.HALF, source.FULL


def main():
    source.SOURCES.clear()
    source.SELECTIONS.clear()
    cases = source.read(source.SOURCE)
    follow_path = BASE / "本轮续测说明.md"
    gateway_path = Path("teach-studio/backend/tests/test_ros_gateway.py")
    store_path = Path("teach-studio/backend/tests/test_store.py")
    follow, gateway, store = [source.read(path) for path in (follow_path, gateway_path, store_path)]
    records = [json.loads(line) for line in cases]
    checks = []
    for start, state in ((3, "PAUSED"), (10, "EMERGENCY_STOP"), (17, "PAUSED"), (24, "EMERGENCY_STOP")):
        group = records[start - 1:start + 5]
        assert group[0]["event"] == "case_start"
        assert group[2]["observed"]["state"] == state
        assert group[4]["observed"]["state"] == "NORMAL"
        assert group[5]["event"] == "case_passed"
        checks.append({key: group[5][key] for key in ("case", "at", "event", "current_request", "queued_request")})
    assert records[30]["event"] == "suite_passed" and records[30]["cases"] == len(checks)
    assert '"interrupted"' in store[50] and '"running"' in store[52] and '"interrupted"' in store[53]
    assert "两次脚本异常均保留" in follow[34]

    groups = [source.excerpt(cases, start, start + 5, source.SOURCE, HALF) for start in (3, 10, 17, 24)]
    boundary = []
    for number in (9, 16, 23, 30, 31):
        boundary += source.excerpt(cases, number, number, source.SOURCE, FULL)
    follow_rows = source.excerpt(follow, 31, 35, follow_path, FULL)
    gateway_rows = source.excerpt(gateway, 58, 75, gateway_path, HALF)
    store_rows = source.excerpt(store, 45, 54, store_path, HALF)
    coverage = sorted(number for item in source.SELECTIONS if item["file"] == source.SOURCE.as_posix()
                      for number in range(item["start"], item["end"] + 1))
    assert coverage == list(range(3, 32))

    top = 176
    first_height = max(source.height(items) for items in groups[:2])
    second_y = top + first_height + 32
    second_height = max(source.height(items) for items in groups[2:])
    boundary_y = second_y + second_height + 96
    follow_y = boundary_y + source.height(boundary) + 120
    software_y = follow_y + source.height(follow_rows) + 220
    software_height = max(source.height(gateway_rows), source.height(store_rows))
    total_height = software_y + software_height + 235
    drawing.WIDTH, drawing.HEIGHT = WIDTH, total_height
    drawing.CANVAS = Image.new("RGB", (WIDTH, total_height), "white")
    drawing.DRAW = ImageDraw.Draw(drawing.CANVAS)
    drawing.label(MARGIN, 25, "控制专项完整记录与任务终态核验", size=54, bold=True)
    drawing.label(MARGIN, 104, "cases.jsonl 第3—31行全部保留　｜　2026-12-06　｜　原始时间 +08:00；长行仅显示折行", size=29, color=drawing.MUTED)
    for index, (items, start) in enumerate(zip(groups, (3, 10, 17, 24))):
        x = MARGIN + (HALF + GAP) * (index % 2)
        y, box_height = (top, first_height) if index < 2 else (second_y, second_height)
        title = ("（a）暂停与恢复 · 运动中", "（b）软件急停与恢复 · 运动中", "（a）续：暂停与恢复 · HOME中", "（b）续：软件急停与恢复 · HOME中")[index]
        source.panel(x, y, HALF, box_height, title, f"cases.jsonl 第{start}—{start + 5}行 · 原文、时间、状态、事务编号与通过标记", items, drawing.BLUE if index % 2 == 0 else drawing.GREEN)
    drawing.label(MARGIN, boundary_y - 64, "软件急停记录的范围：编码器回读稳定性，不代表物理停止距离或停止时间。", size=28, color=drawing.MUTED)
    source.panel(MARGIN, boundary_y, FULL, source.height(boundary), "组间状态、最终状态与4项测试汇总", "cases.jsonl 第9、16、23、30、31行 · 与上方记录共同覆盖第3—31行，无遗漏", boundary, drawing.GRAY)
    drawing.label(MARGIN, follow_y - 78, "任务终态与后续请求（独立的受控网络中断记录）", size=39, bold=True, color=drawing.GRAY)
    source.panel(MARGIN, follow_y, FULL, source.height(follow_rows), "任务失败、设备恢复、新请求完成及脚本异常说明", "本轮续测说明.md 第31—35行 · 时间、任务编号、失败与恢复记录完整保留", follow_rows, drawing.GRAY)
    bottom = follow_y + source.height(follow_rows)
    drawing.label(MARGIN, bottom + 24, "原失败任务仍为 failed，未自动重放；随后新建任务完成两点。设备事务恢复与任务终态分别记录。", size=29, color=drawing.MUTED)
    drawing.label(MARGIN, bottom + 76, "第35行记录两次脚本异常；不能将本轮续测描述为全程无异常。", size=29, color=drawing.MUTED)
    drawing.label(MARGIN, software_y - 70, "软件终态、迟到状态更新与重启处理（源码辅助证据）", size=36, bold=True, color=drawing.GRAY)
    source.panel(MARGIN, software_y, HALF, software_height, "ROS控制终态：stopped / canceled", "teach-studio/backend/tests/test_ros_gateway.py 第58—75行", gateway_rows, drawing.GRAY)
    source.panel(MARGIN + HALF + GAP, software_y, HALF, software_height, "重启标记与迟到状态更新保护", "teach-studio/backend/tests/test_store.py 第45—54行", store_rows, drawing.GRAY)
    bottom = software_y + software_height
    drawing.label(MARGIN, bottom + 25, "test_store：未完成任务恢复为 interrupted；之后写入 running，断言仍为 interrupted；已成功任务保持 succeeded。", size=28, color=drawing.MUTED)
    drawing.label(MARGIN, bottom + 77, "上述迟到反馈证据限于 Store 层状态更新保护；未据此推断真实 ROS 或串口迟到报文已完成实机验证。", size=28, color=drawing.MUTED)
    drawing.label(MARGIN, bottom + 129, "本次仅整理原始证据与软件用例，未重新运行测试；原文件哈希保持一致。", size=28, color=drawing.MUTED)
    drawing.label(MARGIN, bottom + 181, f"主证据：{source.SOURCE.as_posix()}", size=25, color=drawing.MUTED)

    OUTPUT.mkdir(parents=True, exist_ok=True)
    target = OUTPUT / "控制专项与任务终态完整合图.png"
    drawing.CANVAS.save(target, dpi=(300, 300))
    outputs = [target]
    # 同时导出正文用主图和辅助核验图，避免完整长图缩小时难以阅读。
    for name, bounds in (
        ("控制专项四项实测图.png", (0, 0, WIDTH, follow_y - 110)),
        ("任务终态与后续请求核验图.png", (0, follow_y - 98, WIDTH, total_height)),
    ):
        path = OUTPUT / name
        drawing.CANVAS.crop(bounds).save(path, dpi=(300, 300))
        outputs.append(path)
    assert all(hashlib.sha256((ROOT / item["file"]).read_bytes()).hexdigest() == item["sha256"] for item in source.SOURCES)
    manifest = {
        "source_commit": subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip(),
        "sources": source.SOURCES, "selections": source.SELECTIONS, "source_unchanged": True,
        "cases_lines": coverage, "checks": checks, "suite_cases": 4, "size": [WIDTH, total_height], "dpi": 300,
        "outputs": [{"file": path.name, "sha256": hashlib.sha256(path.read_bytes()).hexdigest()} for path in outputs],
    }
    (OUTPUT / "控制专项完整合图校验.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(json.dumps({"size": manifest["size"], "covered_lines": len(coverage), "cases": len(checks), "source_unchanged": True}))


if __name__ == "__main__":
    main()
