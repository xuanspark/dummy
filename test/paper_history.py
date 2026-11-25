"""只读恢复人工实验进度；练习、未评价及回放不完整的组不会计入完成数。"""

import json


TARGETS = [2, 4, 0]
TASK_SCHEME = "UNIFIED_J1_2_4_0_V1"
TEACH_TASK_SCHEME = "TEACHER_DEFINED_POINTS_V2"


def is_unified_trial(trial):
    if trial.get("mode") == "GUI":
        return trial.get("target_j1") == TARGETS and trial.get("point_policy", "fixed_j1_targets") == "fixed_j1_targets"
    return trial.get("task_scheme") in {TASK_SCHEME, TEACH_TASK_SCHEME} and trial.get("point_policy") in {
        "unified_fixed_targets",
        "teacher_defined_feedback",
    }


def load_progress(folder):
    results = {}
    reviews = set()
    motions = {}
    for path in sorted(folder.rglob("trials.jsonl")):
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
            if event["event"] == "result":
                results[event["trial"]["id"]] = event["trial"]
            elif event["event"] == "review" and event.get("review", "").strip():
                reviews.add(event["trial_id"])
            elif event["event"] == "execute_point":
                motions.setdefault(event["trial_id"], []).append(event)
    counts = {mode: {"executed": 0, "reviewed": 0} for mode in ("GUI", "TEACH")}
    pending = []
    expected = [(loop, index) for loop in (1, 2) for index in range(3)]
    for identifier, trial in results.items():
        if trial.get("practice") is not False or trial["state"] != "succeeded":
            continue
        if not is_unified_trial(trial):
            continue
        steps = motions.get(identifier, [])
        if [(step["loop"], step["index"]) for step in steps] != expected:
            continue
        if any(step["max_error_deg"] > 0.5 for step in steps):
            continue
        counts[trial["mode"]]["executed"] += 1
        if identifier in reviews:
            counts[trial["mode"]]["reviewed"] += 1
        else:
            pending.append(trial)
    pending.sort(key=lambda trial: trial["started_at"])
    return counts, pending
