"""只读复核归档证据，输出本目录的核验结果与文件校验清单。"""

from collections import Counter, defaultdict
import csv
from datetime import datetime, timezone, timedelta
import hashlib
import json
from pathlib import Path
import re
import sqlite3
import tarfile


BUNDLE = Path(__file__).resolve().parent
DAY = BUNDLE.parent
ROOT = BUNDLE.parents[2]
RESULTS = ROOT / "测试结果"
CHECKS = []
SOURCES = set()


def check(name, actual, expected):
    CHECKS.append({"项目": name, "实际": actual, "预期": expected,
                   "通过": actual == expected})


def track(path):
    path = path.resolve()
    SOURCES.add(path)
    return path


def read_json(path):
    return json.loads(track(path).read_text(encoding="utf-8-sig"))


def read_csv(path):
    with track(path).open(encoding="utf-8-sig", newline="") as stream:
        rows = list(csv.DictReader(stream))
    return rows


def read_jsonl(path):
    return [json.loads(line) for line in track(path).read_text(
        encoding="utf-8-sig").splitlines() if line.strip()]


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def verify_links():
    errors = []
    total = 0
    docs = list(BUNDLE.rglob("*.md")) + [
        DAY / "补测总报告.md", DAY / "最新需求状态.md",
        DAY / "ROS真实链路/阶段数据说明.md",
        ROOT / "开发清单/编译指南.md", ROOT / "MD/06-整改任务列表.md",
        ROOT / "MD/07-状态机与命令仲裁.md",
    ]
    for doc in docs:
        for target in re.findall(r"\]\(([^)]+)\)", doc.read_text(encoding="utf-8-sig")):
            if "://" in target or target.startswith("#"):
                continue
            total += 1
            destination = (doc.parent / target.split("#")[0]).resolve()
            if not destination.exists():
                errors.append({"文档": str(doc.relative_to(ROOT)), "链接": target})
            elif destination.is_file():
                track(destination)
    check("本次文档本地链接失效数", errors, [])
    return total


def verify_hardware():
    folder = BUNDLE / "硬件源码复核"
    boards = read_json(folder / "硬件BOM解析.json")
    inventory = read_json(folder / "来源与数量核对.json")
    check("硬件板卡数", len(boards), 3)
    expected = {"主控板": [52, 98, 99], "35电机板": [31, 72, 74], "42电机板": [31, 79, 82]}
    for board, summary in zip(boards, inventory["boards"]):
        check(board["board"] + "来源哈希", digest(track(ROOT / board["source"])), board["sha256"])
        rows = board["bom"]["both"]
        check(board["board"] + "BOM行数器件及图形数",
              [len(rows), sum(row[0] for row in rows), len(board["components"])], expected[board["board"]])
        check(board["board"] + "位号数量一致", all(row[0] == len(row[3]) for row in rows), True)
        included = {index for row in rows for ref, index in row[3]}
        check(board["board"] + "位号与图形关联",
              all(board["components"][index]["ref"] == ref for row in rows for ref, index in row[3]), True)
        omitted = [{"index": index, **part} for index, part in enumerate(board["components"])
                   if index not in included]
        check(board["board"] + "BOM排除项", omitted, summary["outside_bom"])
        parts = {ref: row[1] for row in rows for ref, index in row[3]}
        reference, model = ("U12", "STM32F405RGT6") if board["board"] == "主控板" else ("U3", "STM32F103CBT6")
        check(board["board"] + "设计MCU", parts[reference], model)
    check("三板BOM导出行数", len(read_csv(folder / "三板器件明细.csv")), 114)
    for name in ["三板器件明细.csv", "七节点单位换算.csv"]:
        check(name + "统一LF换行", b"\r" in track(folder / name).read_bytes(), False)
    for item in inventory["sources"]:
        path = track(ROOT / item["path"])
        check("硬件源码来源/" + item["path"], [path.stat().st_size, digest(path)],
              [item["bytes"], item["sha256"]])
    units = read_csv(folder / "七节点单位换算.csv")
    nodes = read_csv(DAY / "参数补全/七节点参数.csv")
    check("单位换算节点顺序", [row["节点"] for row in units], [row["节点"] for row in nodes])
    for row, node in zip(units, nodes):
        ratio = float(node["源码减速比"])
        check(row["节点"] + "速度等效配置", float(row["源码等效速度_度每秒"]),
              round(float(node["配置SPEED"]) * 360 / ratio, 6))
        check(row["节点"] + "加速度等效配置", float(row["源码等效加速度_度每秒平方"]),
              round(float(node["配置ACC"]) * 360 / ratio, 6))
        if node["实物名义减速比"]:
            physical_ratio = float(node["实物名义减速比"])
            check(row["节点"] + "实物比速度配置换算", float(row["实物比换算速度_度每秒"]),
                  round(float(node["配置SPEED"]) * 360 / physical_ratio, 6))
            check(row["节点"] + "实物比加速度配置换算", float(row["实物比换算加速度_度每秒平方"]),
                  round(float(node["配置ACC"]) * 360 / physical_ratio, 6))
        else:
            check(row["节点"] + "未确认参考比时不推定机械输出", [row["实物比换算速度_度每秒"],
                  row["实物比换算加速度_度每秒平方"]], ["", ""])
    physical = read_csv(BUNDLE / "传动与夹爪补充/实物传动参数.csv")
    check("七节点实物传动记录数", len(physical), 7)
    check("当前参考型号", [row["减速机型号"] for row in physical],
          ["mini11-50"] * 4 + ["mini8-50", "未标注独立减速机", "无独立减速机"])
    check("当前参考名义比", [row["实物名义减速比"] for row in physical],
          ["50"] * 5 + ["", ""])
    check("参考命名谐波减速机总数", sum(bool(row["实物名义减速比"]) for row in physical), 5)
    check("J6不再采用原口述减速机", physical[5]["连接方式"], "35电机末端组件")
    check("已明确参考比与当前源码差异轴", [row["节点"] for row in physical
          if row["实物名义减速比"] and row["现有源码系数"] != row["实物名义减速比"]], [])
    check("主表实物型号一致", [row["实物减速机"] for row in nodes], [row["减速机型号"] for row in physical])
    check("主表实物比一致", [row["实物名义减速比"] for row in nodes], [row["实物名义减速比"] for row in physical])
    audit = read_json(BUNDLE / "整理版本来源核对.json")
    check("整理版来源文件数量", len(audit["sources"]), 16)
    for item in audit["sources"]:
        path = track(ROOT / item["path"])
        check("整理版来源/" + item["path"], [path.stat().st_size, digest(path)],
              [item["bytes"], item["sha256"]])
    check("两份V2模型产品与装配关系数",
          [[model["product_count"], model["assembly_edge_count"]] for model in audit["models"]],
          [[71, 197], [72, 198]])
    for model in audit["models"]:
        counts = model["named_part_instances"]
        check(model["path"] + "参考命名减速机数量",
              [counts["普赢 减速机 minif-11-50"], counts["普赢min8-50 谐波减速器"]], [4, 1])
        paths = [item["assembly_path"] for item in model["selected_instances"]
                 if item["name"] == "普赢min8-50 谐波减速器"]
        check(model["path"] + "mini8-50位于J5", len(paths) == 1 and "J5" in paths[0], True)
    check("整理包旧固件系数分列", [axis["ratio"] for axis in audit["firmware"][0]["axes"]],
          [30, 30, 30, 24, 30, 50])
    check("当前工程系数保持不变", [axis["ratio"] for axis in audit["firmware"][1]["axes"]],
          [50, 50, 50, 50, 50, 30])
    gripper = read_json(BUNDLE / "传动与夹爪补充/夹爪资料来源.json")
    for item in gripper["sources"]:
        path = track(ROOT / item["path"])
        check("夹爪资料原件/" + item["path"], [path.stat().st_size, digest(path)],
              [item["bytes"], item["sha256"]])
    check("参数总表条数", len(read_csv(DAY / "参数补全/参数总表.csv")), 86)
    check("最新需求条数", len(read_csv(DAY / "参数补全/最新需求状态.csv")), 40)
    from openpyxl import load_workbook
    workbook = load_workbook(track(DAY / "参数补全/参数补全数据.xlsx"), read_only=True)
    for index, name in [(0, "参数总表.csv"), (1, "七节点参数.csv"), (3, "最新需求状态.csv")]:
        with track(DAY / "参数补全" / name).open(encoding="utf-8-sig", newline="") as stream:
            expected_rows = list(csv.reader(stream))
        actual = [["" if value is None else str(value) for value in row]
                  for row in workbook.worksheets[index].iter_rows(values_only=True)]
        check(name + "工作簿逐单元格一致", actual == expected_rows, True)
    workbook.close()


def verify_measurements():
    rows = read_csv(DAY / "实测数据的参数/原始读数明细.csv")
    check("外部测量读数数", len(rows), 103)
    check("静态读数数", sum(row["项目编号"].startswith("S") for row in rows), 25)
    grouped = defaultdict(list)
    for row in rows:
        grouped[row["项目编号"]].append(row)
    summary = read_csv(DAY / "实测数据的参数/七项结果汇总.csv")
    values = {}
    for row in summary:
        key = row["项目编号"]
        samples = grouped[key]
        check(f"{key}读数数", len(samples), int(row["原始读数数量"]))
        numbers = [float(item["原始偏差"]) for item in samples]
        if key in {"D2", "D3"}:
            repeats = defaultdict(list)
            for item in samples:
                repeats[item["目标或重复编号"]].append(float(item["原始偏差"]))
            value = max(max(items) - min(items) for items in repeats.values())
        else:
            value = max(abs(number) for number in numbers)
        values[key] = value
        check(f"{key}给定算法复算", value, float(row["计算值"]))
    return values


def verify_formal_trials():
    folder = RESULTS / "论文补测-20261126/双模态现场补测-20261126-1530"
    trials = read_csv(folder / "正式试次.csv")
    feedback = read_csv(folder / "七通道逐点反馈.csv")
    check("新版人工成功试次数", len(trials), 4)
    check("新版人工模式计数", dict(Counter(row["mode"] for row in trials)),
          {"GUI": 2, "TEACH": 2})
    check("新版人工反馈数", len(feedback), 24)
    for trial in trials:
        selected = [row for row in feedback if row["trial_id"] == trial["trial_id"]]
        check(f"试次{trial['trial_id']}反馈数", len(selected), 6)
        check(f"试次{trial['trial_id']}终态", trial["state"], "succeeded")
        coverage = {(int(row["round"]), int(row["point"])) for row in selected}
        check(f"试次{trial['trial_id']}点轮覆盖数", len(coverage), 6)
        joint_error = hand_error = 0.0
        for row in selected:
            target, actual = json.loads(row["target_deg"]), json.loads(row["actual_deg"])
            check(f"七通道{trial['trial_id']}/{row['round']}/{row['point']}",
                  [len(target), len(actual)], [7, 7])
            joint_error = max(joint_error, *(abs(a-b) for a, b in zip(target[:6], actual[:6])))
            hand_error = max(hand_error, abs(target[6] - actual[6]))
        check(f"试次{trial['trial_id']}六轴误差", round(joint_error, 6),
              round(float(trial["max_joint_readback_error_deg"]), 6))
        check(f"试次{trial['trial_id']}手爪误差", round(hand_error, 6),
              round(float(trial["max_hand_error_deg"]), 6))
    events = read_jsonl(folder / "trials.jsonl")
    return [{"时间": row["timestamp"], "试次": row["trial"]["id"],
             "错误": row["error"]} for row in events if row.get("event") == "error"]


def verify_archive(path, expected_sha, database_suffix, expected_counts):
    track(path)
    check(path.name + "压缩包校验", digest(path), expected_sha)
    with tarfile.open(path) as archive:
        manifest_name = next(name for name in archive.getnames()
                             if name.endswith("/snapshot_manifest.json"))
        prefix = manifest_name.rsplit("/", 1)[0]
        manifest_stream = archive.extractfile(manifest_name)
        if manifest_stream is None:
            raise ValueError("压缩包清单不是普通文件")
        manifest = json.load(manifest_stream)
        for item in manifest["files"]:
            item_stream = archive.extractfile(prefix + "/" + item["path"])
            if item_stream is None:
                raise ValueError("压缩包清单中的条目不是普通文件")
            data = item_stream.read()
            check(path.name + "/" + item["path"],
                  hashlib.sha256(data).hexdigest(), item["sha256"])
        database_name = prefix + "/" + database_suffix
        database_stream = archive.extractfile(database_name)
        if database_stream is None:
            raise ValueError("数据库备份不是普通文件")
        data = database_stream.read()
        with sqlite3.connect(":memory:") as database:
            # 一致备份仍带WAL模式头；只将内存副本切为普通日志模式以支持反序列化。
            memory_data = bytearray(data)
            memory_data[18:20] = b"\x01\x01"
            database.deserialize(bytes(memory_data))
            check(path.name + "备份完整性", database.execute(
                "PRAGMA integrity_check").fetchone()[0], "ok")
            counts = {name: database.execute(f"SELECT COUNT(*) FROM {name}").fetchone()[0]
                      for name in expected_counts}
            check(path.name + "备份表计数", counts, expected_counts)
    return len(manifest["files"])


def verify_supplement():
    folder = DAY / "USB逐笔复测-1654"
    summary = read_json(folder / "采集摘要.json")
    rows = read_jsonl(folder / "transactions.jsonl")
    wire = read_jsonl(folder / "wire.jsonl")
    check("本轮USB事务总数", len(rows), 126)
    check("本轮USB复测完成与通过", [summary["completed"], summary["passed"]], [True, True])
    check("USB新复测不替换历史证据", summary["historical_evidence_replaced"], False)
    for name, expected_hash in summary["sha256"].items():
        check("USB原件哈希/" + name, digest(track(folder / name)), expected_hash)
    packets = []
    invalid_blocks = []
    for index, event in enumerate(wire):
        payload = bytes.fromhex(event["hex"])
        if len(payload) != event["bytes"]:
            invalid_blocks.append(index)
        if event["direction"] == "TX":
            packets.append({"tx": payload, "rx": bytearray()})
        elif event["direction"] == "RX" and packets:
            packets[-1]["rx"].extend(payload)
    check("USB原始块字节数不一致索引", invalid_blocks, [])
    check("USB原始发送数", len(packets), len(rows))
    for index, (packet, row) in enumerate(zip(packets, rows)):
        check("USB逐笔发送对应/" + str(index), packet["tx"].hex(),
              f"T:{row['request']} {row['command']}\n".encode("ascii").hex())
        prefix = f"R:{row['request']} ".encode("ascii")
        lines = [line for line in bytes(packet["rx"]).splitlines(keepends=True) if line.startswith(prefix)]
        expected_lines = [(line + "\r\n").encode("ascii") for line in row["lines"]]
        actual_lines = [line[len(prefix):] for line in lines]
        check("USB逐笔响应对应/" + str(index), [line.hex() for line in actual_lines],
              [line.hex() for line in expected_lines])
        check("USB逐笔终行字节数/" + str(index), len(lines[-1]) if lines else None, row["response_bytes"])
    for length in (63, 64, 65):
        selected = [row for row in rows if row["group"] == f"length_{length}"]
        check(f"USB{length}字节逐笔数", len(selected), 30)
        check(f"USB{length}字节实际长度", [row["response_bytes"] for row in selected], [length] * 30)
    for group in ("length_63", "length_64", "length_65", "status_control"):
        selected = [row for row in rows if row["group"] == group]
        delays = [row["latency_ms"] for row in selected]
        actual = [len(selected), sum(row["success"] for row in selected),
                  round(sum(delays) / len(delays), 4), max(delays)]
        recorded = summary["groups"][group]
        check("USB分组统计/" + group, actual,
              [recorded["attempts"], recorded["passed"], recorded["mean_ms"], recorded["max_ms"]])
    audit_folder = BUNDLE / "固件与历史零偏核对"
    audit = read_json(audit_folder / "核对结果.json")
    for item in audit["固件"]:
        board = item["板型"]
        binary, elf, derived = [track(audit_folder / name) for name in (
            board + ".bin", board + ".elf", board + "_from_elf.bin")]
        check(board + "归档固件字节数", binary.stat().st_size, item["BIN字节数"])
        check(board + "归档固件SHA", [digest(binary), digest(elf), digest(derived)],
              [item["BIN_SHA256"], item["ELF_SHA256"], item["ELF导出BIN_SHA256"]])
        check(board + "ELF导出BIN逐字节一致", binary.read_bytes() == derived.read_bytes(), True)
    for item in audit["历史零偏"]:
        node = item["节点"]
        original = track(ROOT / item["来源"])
        archived = track(audit_folder / f"{node}_memory_20261122.log")
        check(node + "历史GDB原件哈希", [digest(original), digest(archived)], [item["SHA256"]] * 2)
        check(node + "历史零偏不倒填日期", [item["读取日期"], item["当日重新读取"]], ["2026-11-22", "否"])


def verify_append():
    folder = BUNDLE / "新版追加正式数据"
    summary = read_json(folder / "追加统计.json")
    trials = read_csv(folder / "追加正式试次.csv")
    feedback = read_csv(folder / "追加七通道反馈.csv")
    original = read_jsonl(DAY / summary["session_id"] / "trials.jsonl")
    states = {str(row["trial"]["id"]): row["trial"]["state"] for row in original
              if row["event"] in {"start", "result", "cancelled"}}
    check("追加试次来源编号", sorted(row["trial_id"] for row in trials), sorted(states))
    for item in summary["原件与工具"]:
        check("追加原件与工具哈希/" + item["路径"], digest(track(ROOT / item["路径"])), item["SHA256"])
    for trial in trials:
        identifier = trial["trial_id"]
        steps = [step for step in feedback if step["trial_id"] == identifier]
        check("追加试次原始状态/" + identifier, trial["状态"], states[identifier])
        check("追加试次反馈计数/" + identifier, len(steps), int(trial["有效反馈数"]))
        if trial["回放核验通过"] == "True":
            check("追加成功必须原件成功/" + identifier, trial["状态"], "succeeded")
            check("追加成功必须六条完整反馈/" + identifier,
                  [(int(step["轮次"]), int(step["点号"])) for step in steps],
                  [(loop, index) for loop in (1, 2) for index in (1, 2, 3)])
        if trial["状态"] == "failed":
            check("追加失败不计成功/" + identifier, trial["回放核验通过"], "False")
        for index, step in enumerate(steps):
            errors = [abs(float(step[f"J{axis}目标_度"]) - float(step[f"J{axis}反馈_度"])) for axis in range(1, 8)]
            check("追加七通道误差复算/" + identifier + "/" + str(index),
                  [round(max(errors[:6]), 6), round(errors[6], 6)],
                  [float(step["关节最大回读误差_度"]), float(step["手爪误差_度"])])
            check("追加反馈手爪标定端不缺失/" + identifier + "/" + str(index),
                  bool(step["闭合标定端_度"] and step["张开标定端_度"]), True)
    check("追加逐点反馈总数", len(feedback), summary["逐点反馈数"])
    for mode in ("GUI", "TEACH"):
        selected = [row for row in trials if row["模式"] == mode and row["正式组"] == "True"]
        passed = [row for row in selected if row["回放核验通过"] == "True"]
        check("追加模式数量/" + mode,
              [len(selected), len(passed), sum(bool(row["评价"].strip()) for row in passed)],
              [summary["统计"][mode][name] for name in ("正式尝试", "成功", "已评价成功")])


def main():
    link_count = verify_links()
    verify_hardware()
    measurements = verify_measurements()
    errors = verify_formal_trials()
    check("新版GUI录入校验错误事件数", len(errors), 3)
    verify_supplement()
    verify_append()
    for name, expected in [("命令节点边界.csv", 12), ("整改验收对应表.csv", 14)]:
        check(name + "条数", len(read_csv(BUNDLE / name)), expected)
    check("七节点参数数", len(read_csv(DAY / "参数补全/七节点参数.csv")), 7)

    continuous = read_json(DAY / "连续运行正式数据/连续运行统计.json")
    check("连续运行循环数", len(read_csv(DAY / "连续运行正式数据/逐循环记录.csv")), 568)
    check("连续运行运动反馈数", len(read_csv(DAY / "连续运行正式数据/逐点关节回读.csv")), 1704)
    transactions = read_jsonl(DAY / "连续运行-1153/transactions.jsonl")
    running = [row for row in transactions if str(row.get("group", "")).startswith("C04_cycle_")]
    check("连续运行会话事务数（含准备收尾）", len(transactions), continuous["transaction_count"])
    check("连续运行窗口事务数", len(running), 8520)
    check("连续运行窗口失败数", sum(not row.get("success") for row in running), 0)
    check("连续运行会话失败数", sum(not row.get("success") for row in transactions), 0)
    for item in read_json(DAY / "连续运行正式数据/原始证据校验.json"):
        path = track(ROOT / item["path"])
        check("连续运行原件/" + path.name, digest(path), item["sha256"])

    cancel_folder = DAY / "示教取消实测"
    cancel = read_json(cancel_folder / "取消核验.json")
    check("取消保存与执行计数", [cancel["point_records"], cancel["retained_points"],
                               cancel["execute_point_records"]], [1, 1, 0])
    for line in track(cancel_folder / "原始文件校验.sha256").read_text(encoding="utf-8-sig").splitlines():
        if not line.strip():
            continue
        expected, relative = line.split(maxsplit=1)
        path = track(cancel_folder / relative.strip())
        check("取消原件/" + relative, digest(path), expected)

    grasp = RESULTS / "论文实机补测-20261204/三十轮抓取实测"
    grasp_summary = read_json(grasp / "统计摘要.json")
    check("完整抓取轮数", grasp_summary["completed_cycles"], 30)
    check("抓取阶段反馈数", len(read_csv(grasp / "逐阶段七通道反馈.csv")), 240)
    check("抓取超时尝试", grasp_summary["continuation_failed_attempts"], 1)

    tasks = read_csv(DAY / "ROS正式数据/任务汇总.csv")
    feedback = read_csv(DAY / "ROS正式数据/逐点七通道反馈.csv")
    check("ROS任务数", len(tasks), 7)
    check("ROS驱动反馈数", len(feedback), 17)
    check("ROS手爪动作反馈数", sum(row["hand_action"] != "none" for row in feedback), 12)
    archive_counts = []
    archive_counts.append(verify_archive(
        DAY / "ROS真实链路/运动阶段快照.tar.gz",
        "2325bba910a08f1f69282bd83ffc7fcdbd5e43d94e264c88ab5479b9e1b553fc",
        "motion_backup_1314/teach.db",
        {"programs": 6, "points": 11, "settings": 0, "tasks": 7, "task_events": 51}))
    archive_counts.append(verify_archive(
        DAY / "ROS真实链路/只读阶段快照.tar.gz",
        "72b0b36b9c7dd57b4c630e9bc6352fca70df79bdd132bd08049e2969777f761d",
        "readonly_archive_1301/teach.db",
        {"programs": 1, "points": 1, "settings": 0, "tasks": 1, "task_events": 3}))

    report = {"核验时间": datetime.now(timezone(timedelta(hours=8))).isoformat(),
              "范围": "只读文件复核；未连接设备；未修改活动数据库或原始采集件",
              "本地链接数": link_count, "快照逐文件核对数": archive_counts,
              "测量复算": measurements, "GUI原始错误": errors,
              "检查数": len(CHECKS), "失败数": sum(not item["通过"] for item in CHECKS),
              "检查": CHECKS}
    (BUNDLE / "核验结果.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    sources = SOURCES | {path for path in BUNDLE.rglob("*") if path.is_file()
                         and path.name != "文件校验清单.json" and "__pycache__" not in path.parts}
    manifest = [{"路径": str(path.relative_to(ROOT)).replace("\\", "/"),
                 "字节数": path.stat().st_size, "sha256": digest(path)}
                for path in sorted(sources)]
    (BUNDLE / "文件校验清单.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(json.dumps({key: report[key] for key in ["检查数", "失败数", "本地链接数", "快照逐文件核对数"]}, ensure_ascii=False))
    for item in CHECKS:
        if not item["通过"]:
            print(json.dumps(item, ensure_ascii=False))
    raise SystemExit(1 if report["失败数"] else 0)


if __name__ == "__main__":
    main()
