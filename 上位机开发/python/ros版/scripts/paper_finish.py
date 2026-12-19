"""补测收尾：真实采点持久化回读、数据库一致快照和人工实验汇总。"""

import argparse
import csv
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import sqlite3
import statistics

from paper_collect import Experiment


def write_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2), encoding="utf-8")


def import_points(source, folder):
    with source.open(encoding="utf-8-sig", newline="") as stream:
        rows = list(csv.DictReader(stream))
    points = []
    for row in rows:
        measured = bool(row["hand_percent"])
        points.append({
            "joints_deg": [float(row[f"j{index}_deg"]) for index in range(1, 7)],
            "hand_action": "percent" if measured else "none",
            "hand_percent": float(row["hand_percent"]) if measured else 0,
            "speed": 5,
            "dwell_ms": 0,
            "kind": "manual",
            "note": f"{row['record_id']}；来源=实机串口采点导入；时间={row['timestamp']}；"
                    + ("手爪开度由原始角与端点换算" if measured else "手爪开度未知，0仅为模型默认占位，动作设为none")
                    + "；速度5和停留0为导入配置；未执行回放",
        })
    exp = Experiment("http://192.168.2.5:8017", folder)
    try:
        code, health = exp.request("GET", "/api/health")
        if code != 200:
            raise RuntimeError(health)
        program = exp.program("实机示教采点导入-20261125", points)
        code, restored = exp.request("GET", f"/api/programs/{program['id']}")
        matches = code == 200 and len(restored.get("points", [])) == len(points)
        matches = matches and all(
            all(saved[key] == value for key, value in expected.items())
            for expected, saved in zip(points, restored.get("points", []))
        )
        exp.row("D09", "真实采点导入回读", "10条点位及来源说明一致", restored, matches,
                source_csv=str(source), source_points=len(points), physical_playback=False,
                missing_hand_records=[row["record_id"] for row in rows if not row["hand_percent"]])
        if not matches:
            raise AssertionError("真实采点导入回读不一致")
    finally:
        exp.raw.close()


def snapshot(database, folder):
    folder.mkdir(parents=True, exist_ok=False)
    destination = folder / "paper.snapshot.db"
    started = datetime.now(timezone.utc).isoformat()
    with sqlite3.connect(database.resolve().as_uri() + "?mode=ro", uri=True) as source:
        with sqlite3.connect(destination) as target:
            source.backup(target)
            integrity = target.execute("PRAGMA integrity_check").fetchall()
            if integrity != [("ok",)]:
                raise RuntimeError(integrity)
            tables = [row[0] for row in target.execute(
                "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"
            )]
            counts = {}
            for table in tables:
                quoted = '"' + table.replace('"', '""') + '"'
                counts[table] = target.execute(f"SELECT count(*) FROM {quoted}").fetchone()[0]
    write_json(folder / "snapshot.json", {
        "started_at": started,
        "completed_at": datetime.now(timezone.utc).isoformat(),
        "source": str(database),
        "snapshot": destination.name,
        "method": "SQLite在线backup API；源数据库只读连接",
        "integrity_check": "ok",
        "tables": counts,
        "sha256": hashlib.sha256(destination.read_bytes()).hexdigest(),
    })
    print("SNAPSHOT PASS", counts)


def human_report(source, folder):
    folder.mkdir(parents=True, exist_ok=True)
    trials = {}
    for path in sorted(source.rglob("trials.jsonl")):
        content = path.read_text(encoding="utf-8")
        lines = content.splitlines()
        for index, line in enumerate(lines):
            if not line.strip():
                continue
            try:
                event = json.loads(line)
            except json.JSONDecodeError:
                if index == len(lines)-1 and not content.endswith("\n"):
                    continue
                raise
            value = event.get("trial", {})
            identifier = value.get("id", event.get("trial_id"))
            if identifier is None:
                continue
            key = (str(path.relative_to(source)), str(identifier))
            trial = trials.setdefault(key, {"serial_results": [], "review": "", "values": {}})
            trial["values"].update(value)
            if event["event"] == "execute_point":
                trial["serial_results"].append(event)
            if event["event"] == "review":
                trial["review"] = event["review"]
    rows = []
    expected_order = [(loop, index) for loop in (1, 2) for index in range(3)]
    for (file, identifier), trial in trials.items():
        values = trial["values"]
        motions = trial["serial_results"]
        order = [(event["loop"], event["index"]) for event in motions]
        verified = values.get("state") == "succeeded" and order == expected_order
        verified = verified and all(event["max_error_deg"] <= 0.5 for event in motions)
        rows.append({
            "trial_id": identifier,
            "source_file": file,
            "mode": values.get("mode"),
            "practice": values.get("practice"),
            "state": values.get("state"),
            "started_at": values.get("started_at"),
            "entry_s": values.get("entry_s"),
            "total_s": values.get("total_s"),
            "execution_s": values.get("execution_s"),
            "errors": values.get("errors"),
            "modifications": values.get("modifications"),
            "button_steps": values.get("button_steps"),
            "motion_count": len(motions),
            "execution_verified": verified,
            "review": trial["review"],
            "formal_complete": values.get("practice") is False and verified and bool(trial["review"]),
        })
    if rows:
        with (folder / "人工实验记录.csv").open("w", encoding="utf-8-sig", newline="") as stream:
            writer = csv.DictWriter(stream, fieldnames=list(rows[0]))
            writer.writeheader()
            writer.writerows(rows)
    groups = {}
    for mode in ("GUI", "TEACH"):
        formal = [row for row in rows if row["mode"] == mode and row["practice"] is False]
        completed = [row for row in formal if row["formal_complete"]]
        groups[mode] = {"formal_started": len(formal), "formal_complete": len(completed),
                        "required_complete": 5,
                        "practice_succeeded": sum(row["mode"] == mode and row["practice"] is True
                                                  and row["execution_verified"] for row in rows)}
        for metric in ("entry_s", "total_s", "execution_s"):
            numbers = [row[metric] for row in completed if row[metric] is not None]
            groups[mode][metric] = {"n": len(numbers),
                                    "mean": statistics.mean(numbers) if numbers else None,
                                    "sample_sd": statistics.stdev(numbers) if len(numbers) > 1 else None}
    summary = {"generated_at": datetime.now(timezone.utc).isoformat(), "groups": groups,
               "complete": all(group["formal_complete"] >= 5 for group in groups.values()),
               "note": "按开始时的练习标记统计；需6条顺序正确且误差合格的回放记录及评价。按钮计数不等于全部操作步骤。"}
    write_json(folder / "人工实验统计.json", summary)
    print(json.dumps(groups, ensure_ascii=False))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    subparsers = parser.add_subparsers(dest="command", required=True)
    for command in ("import", "snapshot", "human"):
        action = subparsers.add_parser(command)
        action.add_argument("--source", type=Path, required=True)
        action.add_argument("--folder", type=Path, required=True)
    arguments = parser.parse_args()
    {"import": import_points, "snapshot": snapshot, "human": human_report}[arguments.command](
        arguments.source, arguments.folder
    )
