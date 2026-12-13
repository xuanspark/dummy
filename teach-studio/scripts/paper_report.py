"""由原始测量生成CSV统计表，不补造未测字段。"""

import argparse
import csv
from collections import defaultdict
import json
from pathlib import Path
import re
import statistics


def read_jsonl(path):
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def save_csv(folder, name, rows):
    if not rows:
        return
    keys = list(dict.fromkeys(key for row in rows for key in row))
    with (folder / name).open("w", encoding="utf-8-sig", newline="") as output:
        writer = csv.DictWriter(output, fieldnames=keys)
        writer.writeheader()
        for row in rows:
            writer.writerow({key: json.dumps(value, ensure_ascii=False) if isinstance(value, (dict, list)) else value
                             for key, value in row.items()})


def positions(item):
    return [float(value) for value in item["terminal"].split()[2:8]]


def hand_status(item):
    text = "\n".join(item["lines"])
    angle = re.search(r"HD\[7\].*angle=([-\d.]+)", text)
    limits = re.search(r"CLOSED:([-\d.]+) OPENED:([-\d.]+)", text)
    if not angle or not limits:
        return {}
    angle = float(angle[1])
    closed, opened = map(float, limits.groups())
    return dict(hand_angle_deg=angle, closed_angle_deg=closed, opened_angle_deg=opened,
                derived_hand_percent=100*(angle-closed)/(opened-closed))


def main(base, output):
    base, output = Path(base), Path(output)
    output.mkdir(parents=True, exist_ok=True)
    rows = read_jsonl(base / "software/cases.jsonl")
    vm = base / "artifacts/paper-20261125"
    faults = read_jsonl(vm / "faults/cases.jsonl")
    fixed = read_jsonl(base / "retest/cases.jsonl")
    save_csv(output, "软件与异常测试.csv", rows + faults + fixed)
    gui = json.loads((base / "gui.json").read_text(encoding="utf-8"))
    save_csv(output, "浏览器输入测试.csv", [dict(case=row["input"]["id"], input=row["input"],
             passed=row["passed"], status=row["request"]["status"], saved=row["request"]["response"],
             request=row["request"]["request"], message=row["displayed_message"],
             timestamp=row["request"]["timestamp"]) for row in gui["rows"]])
    tasks = []
    for row in rows:
        if row["category"] != "程序调度":
            continue
        events = row["task"]["events"]
        order = [[event["loop_index"], event["point_index"]] for event in events if event["state"] == "running"]
        expected = [[loop, point] for loop in range(1, row["loops"]+1) for point in range(row["points"])]
        tasks.append(dict(case=row["case"], points=row["points"], loops=row["loops"], speed=row["speed"],
                          dwell_ms=row["dwell_ms"], started_at=row["started_at"], ended_at=row["ended_at"],
                          elapsed_s=row["elapsed_s"], state=row["actual"], order=order,
                          order_passed=order == expected, scope="真实ROS节点和模拟设备"))
    save_csv(output, "程序执行数据.csv", tasks)
    serial = read_jsonl(base / "hardware/transactions.jsonl")
    by_id = {row["request"]: row for row in serial}
    times = {}
    for line in (base / "hardware/串口原始日志.txt").read_text(encoding="utf-8").splitlines():
        match = re.search(r"^(\S+) TX T:(\d+) ", line)
        if match:
            times[int(match[2])] = match[1]
    motion = []
    for request in range(95540470, 95540542, 2):
        item, feedback = by_id[request], by_id[request+1]
        target = [float(value) for value in item["command"][1:].split(",")[:6]]
        actual = positions(feedback)
        error = [b-a for a, b in zip(target, actual)]
        offset = (request-95540470)//2
        motion.append(dict(request=request, timestamp=times[request], repetition=offset//12+1,
                           axis=(offset%12)//2+1, direction="去程" if offset%2 == 0 else "返回",
                           target=target, actual=actual, error_deg=error, max_abs_error_deg=max(map(abs, error)),
                           transaction_s=item["elapsed"], terminal=item["terminal"], speed=5))
    save_csv(output, "六轴往返实测.csv", motion)
    teaching = []
    starts = [95540561, 95540566, 95540571, 95540576, 95540581, 95540586,
              95540596, 95540601, 95540606]
    for index, start in enumerate(starts):
        samples = [positions(by_id[request]) for request in range(start, start+5)]
        teaching.append(dict(record_id=f"P{index+1:02}", timestamp=times[start],
                             **{f"j{i+1}_deg": samples[0][i] for i in range(6)},
                             hand_action="none", hand_percent=None, hand_angle_deg=None,
                             hand_state=int(by_id[start]["terminal"].split("H:")[1].split(":")[0]),
                             speed=5, dwell_ms=0, source="TEACH", transport="串口实验采集",
                             record_result="成功；手爪原始角度未采集", request_ids=list(range(start, start+5)),
                             repeat_read_range_deg=[max(row[i] for row in samples)-min(row[i] for row in samples) for i in range(6)]))
    if 95540627 in by_id:
        point = positions(by_id[95540619])
        hand = hand_status(by_id[95540618])
        teaching.append(dict(record_id="P10", timestamp=times[95540618],
                             **{f"j{i+1}_deg": point[i] for i in range(6)},
                             hand_action="percent", hand_percent=hand["derived_hand_percent"],
                             **hand, hand_state=0, speed=5, dwell_ms=0, source="TEACH",
                             transport="串口实验采集", record_result="成功；开度由保存的端点换算，非实测百分比",
                             request_ids=list(range(95540618, 95540628)),
                             distinction="用户确认第10次只调整手爪；第9点手爪原始角度未采集，无法定量比较"))
    save_csv(output, "实体示教点.csv", teaching)
    gripper = []
    for item in serial:
        if item["command"] not in {"!HD_O", "!HD_POS 50", "!HD_C"}:
            continue
        following = by_id.get(item["request"]+1, {})
        gripper.append(dict(request=item["request"], timestamp=times[item["request"]], command=item["command"],
                            transaction_s=item["elapsed"], terminal=item["terminal"],
                            **(hand_status(following) if following.get("command") == "#STATUS" else {})))
    save_csv(output, "手爪实测.csv", gripper)
    topics = json.loads((vm / "ros-valid/ros-summary.json").read_text(encoding="utf-8"))
    save_csv(output, "ROS话题统计.csv", [dict(topic=key, **value) for key, value in topics.items()])
    ros = read_jsonl(vm / "ros-valid/ros.jsonl")
    services = [item for item in ros if item["kind"] == "service"]
    save_csv(output, "ROS服务实测.csv", services)
    save_csv(output, "ROS动作实测.csv", [item for item in ros if item["kind"].startswith("action_")])
    summary = dict(gui_passed=sum(row["passed"] for row in gui["rows"]), software_passed=sum(row["passed"] for row in rows),
                   software_total=len(rows), faults_passed=sum(row["passed"] for row in faults), fixed=fixed,
                   tasks=tasks, motion_count=len(motion), motion_max_error_deg=max(row["max_abs_error_deg"] for row in motion),
                   motion_mean_s=statistics.mean(row["transaction_s"] for row in motion), teaching_points=len(teaching),
                   gripper_count=len(gripper), topics=topics, services_count=len(services))
    (output / "统计摘要.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({key: value for key, value in summary.items() if key not in {"fixed", "topics"}}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", required=True)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    main(args.base, args.output)
