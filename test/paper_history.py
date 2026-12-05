"""只读恢复人工实验进度；练习、未评价及回放不完整的组不会计入完成数。"""

import json
import math


TARGETS = [2, 4, 0]
TASK_SCHEME = "UNIFIED_J1_2_4_0_V1"
TEACH_TASK_SCHEME = "TEACHER_DEFINED_POINTS_V2"


def is_unified_trial(trial):
    if trial.get("mode") == "GUI":
        policy = trial.get("point_policy", "fixed_j1_targets")
        return (policy == "fixed_j1_targets" and trial.get("target_j1") == TARGETS) or policy == "gui_defined_feedback"
    return trial.get("task_scheme") in {TASK_SCHEME, TEACH_TASK_SCHEME} and trial.get("point_policy") in {
        "unified_fixed_targets",
        "teacher_defined_feedback",
        "custom_feedback",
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
    for identifier, trial in results.items():
        if trial.get("practice") is not False or trial["state"] != "succeeded":
            continue
        if not is_unified_trial(trial):
            continue
        steps = motions.get(identifier, [])
        loops = int(trial.get("loops", 2))
        point_count = int(trial.get("point_count", 3))
        if loops < 1 or point_count < 1:
            continue
        expected = [(loop, index) for loop in range(1, loops + 1) for index in range(point_count)]
        if [(step["loop"], step["index"]) for step in steps] != expected:
            continue
        if any(not valid_error(step.get("joints_max_error_deg", step.get("max_error_deg", 999)), 0.5) for step in steps):
            continue
        if any(not valid_hand_feedback(step) for step in steps):
            continue
        counts[trial["mode"]]["executed"] += 1
        if identifier in reviews:
            counts[trial["mode"]]["reviewed"] += 1
        else:
            pending.append(trial)
    pending.sort(key=lambda trial: trial["started_at"])
    return counts, pending


def valid_error(value, limit):
    return (isinstance(value, (int, float)) and math.isfinite(value) and value >= 0
            and isinstance(limit, (int, float)) and math.isfinite(limit) and limit >= 0
            and value <= limit)


def valid_hand_feedback(step):
    if step.get("hand_action") == "skipped_not_collected":
        target = step.get("target", [])
        return (len(target) == 7 and target[6] is None and step.get("hand_target") is None
                and step.get("hand_percent_target") is None and step.get("hand_error_deg") is None
                and step.get("hand_tolerance_deg") is None)
    if "hand_action" in step:
        return (step["hand_action"] == "executed" and step.get("hand_target") is not None
                and valid_error(step.get("hand_error_deg"), step.get("hand_tolerance_deg")))
    return valid_error(step.get("hand_error_deg", 0), step.get("hand_tolerance_deg", 0.5))
