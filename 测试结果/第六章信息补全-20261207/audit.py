"""复核第六章既有证据；只读原件，不连接设备或替换文档。"""

import argparse
from collections import Counter
from datetime import datetime, timezone, timedelta
import csv
import hashlib
import json
import math
from pathlib import Path
import re
import sqlite3
import statistics
import subprocess
import sys
import tarfile
import xml.etree.ElementTree as ET


ROOT = Path(__file__).resolve().parents[2]
P04 = Path("测试结果/论文实机补测-20261204")
P05 = Path("测试结果/论文实机补测-20261205")
P06 = Path("测试结果/论文实机补测-20261206")
EXTRA = P06 / "追加专项补测"
ROS = EXTRA / "ROS专项-1119"
S1 = EXTRA / "S1追加记录-20261206/更正版-120958"
WS = Path("测试结果/双版WebSocket软件验证-20261206")
SOURCES = {}


def source(path):
    relative = Path(path)
    file = ROOT / relative
    if relative.as_posix() not in SOURCES:
        digest = hashlib.sha256()
        with file.open("rb") as stream:
            for block in iter(lambda: stream.read(1048576), b""):
                digest.update(block)
        SOURCES[relative.as_posix()] = {
            "bytes": file.stat().st_size, "sha256": digest.hexdigest(),
        }
    return file


def read_json(path):
    return json.loads(source(path).read_text(encoding="utf-8-sig"))


def read_csv(path):
    with source(path).open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


def read_lines(path):
    with source(path).open(encoding="utf-8-sig") as stream:
        for line in stream:
            if line.strip():
                yield json.loads(line)


def summarize(values):
    ordered = sorted(values)
    return {
        "samples": len(values), "mean": statistics.mean(values),
        "p95_nearest_rank": ordered[math.ceil(0.95 * len(ordered)) - 1],
        "minimum": min(values), "maximum": max(values),
    }


def verify() -> dict[str, object]:
    baseline = subprocess.check_output(
        ["git", "rev-parse", "HEAD"], cwd=ROOT, text=True,
    ).strip()
    result: dict[str, object] = {"source_commit": baseline, "kind": "既有证据只读复核，非新增实机测试"}
    versions = {}
    for edition, folder in (("local", "host-pc"), ("ros2", "teach-studio")):
        frontend = read_json(f"{folder}/frontend/package.json")["version"]
        backend = source(f"{folder}/backend/app/main.py").read_text(encoding="utf-8")
        backend_version = re.search(r'version="([^"]+)"', backend)
        if backend_version is None:
            raise ValueError(f"未能从 {folder}/backend/app/main.py 读取后端版本号")
        versions[edition] = {
            "frontend": frontend,
            "backend": backend_version.group(1),
        }
    versions["robot_nodes"] = ET.parse(source(
        "teach-studio/ros2_ws/src/robot_nodes/package.xml"
    )).getroot().findtext("version")
    result["source_versions"] = versions

    trials = read_csv(P06 / "正式七通道试次.csv")
    feedback = read_csv(P06 / "正式七通道反馈.csv")
    assert Counter(row["mode"] for row in trials) == {"GUI": 5, "TEACH": 5}
    assert len(feedback) == 60
    for row in trials:
        assert row["state"] == "succeeded" and row["review"].strip()
        assert (row["point_count"], row["loops"], row["feedback_count"]) == ("3", "2", "6")
        rows = [item for item in feedback if item["trial_id"] == row["trial_id"]]
        assert len(rows) == 6
        assert all(item[f"{kind}_j{axis}_deg"] != ""
                   for item in rows for kind in ("target", "actual") for axis in range(1, 8))
    latest = [row for row in feedback if row["trial_id"] == "1796488790288946800"]
    result["teaching"] = {
        "selected_successful_groups": dict(Counter(row["mode"] for row in trials)),
        "feedback_rows": len(feedback),
        "tool_versions": dict(Counter(row["tool_version"] for row in trials)),
        "latest_group_distinct_six_axis_targets": len({
            tuple(row[f"target_j{axis}_deg"] for axis in range(1, 7)) for row in latest
        }),
        "latest_group_distinct_hand_targets": len({row["target_j7_deg"] for row in latest}),
        "scope": "选定完整成功样本，不代表所有尝试的成功率",
    }

    transactions = list(read_lines(P05 / "连续运行-1153/transactions.jsonl"))
    query = [row["terminal_response_ms"] for row in transactions if row["command"].startswith("#")]
    motion = [row["terminal_response_ms"] for row in transactions if row["command"].startswith("&")]
    cycles = [row for row in transactions if row["group"].startswith("C04_cycle_")]
    archived = read_json(P05 / "连续运行正式数据/连续运行统计.json")
    assert len(transactions) == archived["transaction_count"] == 8529
    assert len(cycles) == 8520 and len(motion) == 1704 and len(query) == 6822
    assert not any(not row["success"] for row in transactions)
    query_summary = summarize(query)
    assert math.isclose(query_summary["mean"], archived["query_response"]["mean_ms"], abs_tol=1e-9)
    assert math.isclose(query_summary["p95_nearest_rank"], archived["query_response"]["p95_ms"], abs_tol=1e-9)
    result["continuous_run"] = {
        "elapsed_s": archived["elapsed_s"], "completed_cycles": archived["completed_cycles"],
        "session_transactions": len(transactions), "cycle_transactions": len(cycles),
        "failed_transactions": 0, "query_terminal_response_ms": query_summary,
        "motion_terminal_response_ms": summarize(motion), "scope": archived["scope"],
    }

    pages = read_json(EXTRA / "页面专项-1112/browser_cases.json")
    samples = [sample for page in pages for sample in page.get("samples", [])]
    events = [event for page in pages for event in page.get("results", [])]
    assert len(samples) == 30 and all(row["passed"] for row in samples)
    assert sorted(row["http_status"] for row in events if row["case"] == "dual_page_submit") == [202, 422]
    offline = [row["round"] for row in events if row["case"] == "browser_offline"]
    reconnect = [row["round"] for row in events if row["case"] == "browser_reconnected"]
    assert offline == reconnect == [1, 2, 3]
    inputs = read_json(EXTRA / "页面专项-1112/input_cases.json")["rows"]
    assert len(inputs) == 13
    assert all(row["passed"] and row["response"]["status"] == 422 and not row["unexpected_tx"] for row in inputs)
    result["browser"] = {
        "query_to_terminal_ms": summarize([row["request_to_terminal_ms"] for row in samples]),
        "dual_submit_statuses": [202, 422], "offline_recovery_rounds": len(offline),
        "invalid_inputs_rejected_without_unexpected_tx": len(inputs),
    }

    values = [float(row["偏差（µm）"]) for row in read_csv(S1 / "两批累计30条读数.csv")]
    assert len(values) == 30 and max(map(abs, values)) == 25 and max(values)-min(values) == 41
    result["s1"] = {
        "samples": len(values), "maximum_absolute_um": max(map(abs, values)),
        "range_um": max(values)-min(values), "mean_um": statistics.mean(values),
        "sample_standard_deviation_um": statistics.stdev(values),
        "scope": "现场操作者人工读屏后提供；两批分别保留，非仪器自动导出",
    }
    grasping = read_json(P04 / "三十轮抓取实测/统计摘要.json")
    grasping["batch_completion_fraction"] = 30 / 31
    result["grasping"] = grasping

    controls = list(read_lines(EXTRA / "控制专项复测-1111/cases.jsonl"))
    passed = [row["case"] for row in controls if row["event"] == "case_passed"]
    paused = [row for row in controls if row["event"] == "paused_at_boundary"]
    stopped = [row for row in controls if row["event"] == "software_estop_readback"]
    assert len(passed) == 4 and len(paused) == len(stopped) == 2
    assert all("STATE:PAUSED" in row["status"] for row in paused)
    assert all(row["device_state"] == "EMERGENCY_STOP" for row in stopped)
    result["controls"] = {"passed_cases": passed, "paused_at_boundary": 2, "software_estop_readbacks": 2}

    rows = read_csv(P05 / "ROS正式数据/任务汇总.csv")
    result["ros_historical_task_states"] = dict(Counter(row["state"] for row in rows))
    assert result["ros_historical_task_states"] == {"succeeded": 4, "failed": 1, "stopped": 1, "canceled": 1}
    snapshot = source(ROS / "teach_snapshot.db")
    # 一致快照不可变只读，避免SQLite在原件目录产生WAL和SHM辅助文件。
    with sqlite3.connect(snapshot.resolve().as_uri() + "?mode=ro&immutable=1", uri=True) as connection:
        connection.execute("PRAGMA query_only=ON")
        assert connection.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
        tasks = [{"task_id": row[0], "state": row[1], "progress": json.loads(row[2])}
                 for row in connection.execute("SELECT id,state,progress FROM tasks ORDER BY created_at")]
    assert [row["state"] for row in tasks] == ["succeeded", "failed", "succeeded"]
    action_events = []
    with tarfile.open(source(ROS / "evidence-final.tar.gz"), "r:gz") as archive:
        event_stream = archive.extractfile("evidence/ros/ros_events.jsonl")
        if event_stream is None:
            raise ValueError("压缩包中的 ROS 事件记录不是可读取的文件")
        with event_stream as stream:
            for line in stream:
                row = json.loads(line)
                if row.get("event") in {"program_action_start", "program_action_result", "driver_action_start", "driver_action_result"}:
                    action_events.append(row)
    result["ros_teach_task_links"] = {"tasks": tasks, "action_events": action_events}
    teach = [row for row in action_events if row["task_id"] == "19cee3f74dae4afeaa7d44d0a73ab089"]
    assert Counter(row["event"] for row in teach) == {
        "program_action_start": 1, "program_action_result": 1,
        "driver_action_start": 2, "driver_action_result": 2,
    }
    assert all(row["success"] and row["status"]["simulation"] is False
               for row in teach if row["event"] == "driver_action_result")

    late = list(read_lines("测试结果/ROS实机链路复测-20261206-1430/07-prepare-reconnect/http.jsonl"))
    result["historical_delay"] = [{
        "at": row["at"], "path": row["path"], "http_elapsed_ms": row["elapsed_ms"],
        "device_elapsed_ms": row.get("response", {}).get("elapsed_ms"),
    } for row in late]
    probe = read_json("测试结果/资源占用治理-20261206/guest-evidence/run/http-websocket.json")
    assert probe["status"]["simulation"] is False and probe["websocket"] == "通过"
    result["historical_live_websocket"] = {
        "health": probe["health"], "checked_at_utc": probe["checked_at_utc"],
        "websocket": probe["websocket"], "simulation": False,
    }
    ws_pages = read_json(WS / "pages-final/页面验收结果.json")
    result["websocket_software_pages"] = [{
        key: row[key] for key in ("edition", "version", "runtime", "websocket_live", "silent_stream_http_fallback")
    } for row in ws_pages["results"]]
    logs = {name: source(WS / name / "stdout.log").read_text(encoding="utf-8")
            for name in ("api-local", "api-ros", "unit-final")}
    assert re.search(r"7 passed", logs["api-local"])
    assert re.search(r"9 passed", logs["api-ros"])
    assert re.search(r"pass 24", logs["unit-final"])
    result["websocket_software_tests"] = {"api_local": 7, "api_ros": 9, "frontend": 24, "total": 40}

    import psutil
    memory = psutil.virtual_memory()
    result["resource_preflight"] = {
        "at": datetime.now(timezone(timedelta(hours=8))).isoformat(),
        "available_mib": round(memory.available / 1048576, 1),
        "host_memory_percent": memory.percent,
        "vm_running": any(row.info["name"].lower() == "vmware-vmx.exe"
                          for row in psutil.process_iter(["name"]) if row.info["name"]),
        "new_hardware_test_started": False,
        "memory_gate_passed": memory.available >= 1536 * 1048576 and memory.percent <= 90,
    }
    result["verification_completed"] = True
    return result


def main():
    parser = argparse.ArgumentParser(description="只读复核第六章既有证据，不进行设备测试")
    parser.add_argument("--output-dir", type=Path, help="仅可使用不存在的新目录，避免覆盖既有复核结果")
    args = parser.parse_args()
    if args.output_dir and args.output_dir.exists():
        parser.error("输出目录已存在，请使用新的目录；不会覆盖原记录")
    sys.path[:0] = [str(ROOT), str(ROOT / "teach-studio/scripts")]
    from desktop.resources import cpu_limit
    kernel, job = cpu_limit()
    try:
        result = verify()
        if args.output_dir:
            args.output_dir.mkdir(parents=True, exist_ok=False)
            for name, data in (("信息复核结果.json", result), ("来源校验清单.json", SOURCES)):
                with (args.output_dir / name).open("x", encoding="utf-8") as stream:
                    json.dump(data, stream, ensure_ascii=False, indent=2)
                    stream.write("\n")
        print("既有证据复核完成；未连接设备，未新增实机通过记录。")
        print(json.dumps({key: value for key, value in result.items() if key != "ros_teach_task_links"}, ensure_ascii=False, indent=2))
        return 0
    finally:
        if kernel is not None:
            kernel.CloseHandle(job)


if __name__ == "__main__":
    raise SystemExit(main())
