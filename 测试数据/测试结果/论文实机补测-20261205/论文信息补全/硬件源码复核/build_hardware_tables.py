"""从已解出的BOM和已有参数表生成复核明细，全程只读取本地文件。"""

import csv
import hashlib
import json
from pathlib import Path


FOLDER = Path(__file__).resolve().parent
ROOT = FOLDER.parents[3]
DAY = FOLDER.parents[1]


def write_csv(name, headers, rows):
    with (FOLDER / name).open("w", encoding="utf-8-sig", newline="") as stream:
        writer = csv.writer(stream, lineterminator="\n")
        writer.writerow(headers)
        writer.writerows(rows)


def source_record(relative, kind):
    data = (ROOT / relative).read_bytes()
    return {"path": relative, "kind": kind, "bytes": len(data),
            "sha256": hashlib.sha256(data).hexdigest()}


def main():
    boards = json.loads((FOLDER / "硬件BOM解析.json").read_text(encoding="utf-8"))
    bom_rows = []
    summaries = []
    for board in boards:
        included = set()
        for quantity, value, package, refs, *extra in board["bom"]["both"]:
            if quantity != len(refs):
                raise ValueError("BOM数量与位号数量不一致")
            included.update(index for ref, index in refs)
            bom_rows.append([board["board"], ";".join(ref for ref, index in refs),
                             value, package, quantity, board["source"], board["sha256"]])
        omitted = [{"index": index, **part}
                   for index, part in enumerate(board["components"]) if index not in included]
        summaries.append({"board": board["board"], "bom_rows": len(board["bom"]["both"]),
                          "bom_quantity": sum(row[0] for row in board["bom"]["both"]),
                          "footprints": len(board["components"]),
                          "skipped": board["bom"]["skipped"], "outside_bom": omitted})
    write_csv("三板器件明细.csv", ["板卡", "位号", "型号或数值", "封装", "数量", "来源", "来源SHA256"], bom_rows)

    with (DAY / "参数补全/七节点参数.csv").open(encoding="utf-8-sig", newline="") as stream:
        nodes = list(csv.DictReader(stream))
    unit_rows = []
    for row in nodes:
        ratio = float(row["源码减速比"])
        physical_ratio = float(row["实物名义减速比"]) if row["实物名义减速比"] else None
        unit_rows.append([row["节点"], row["源码减速比"], row["配置SPEED"], "电机转/秒",
                          f'{float(row["配置SPEED"]) * 360 / ratio:.6f}',
                          row["配置ACC"], "电机转/秒²",
                          f'{float(row["配置ACC"]) * 360 / ratio:.6f}',
                          row["配置CURRENT_A"], "配置换算；不是实测最大能力；手爪仅为软件角度坐标",
                          row["实物减速机"], row["实物名义减速比"],
                          f'{float(row["配置SPEED"]) * 360 / physical_ratio:.6f}' if physical_ratio else "",
                          f'{float(row["配置ACC"]) * 360 / physical_ratio:.6f}' if physical_ratio else "",
                          row["差异说明"]])
    write_csv("七节点单位换算.csv", ["节点", "源码减速比", "配置SPEED", "SPEED单位", "源码等效速度_度每秒",
                                    "配置ACC", "ACC单位", "源码等效加速度_度每秒平方", "配置CURRENT_A", "性质",
                                    "实物减速机", "实物名义减速比", "实物比换算速度_度每秒",
                                    "实物比换算加速度_度每秒平方", "差异说明"], unit_rows)

    sources = [source_record(board["source"], "硬件BOM源文件") for board in boards]
    source_paths = [
        "1.Hardware/README.md", "开发清单/固件信息清单-20261122.md", "开发清单/实机测试记录.md",
        "dummy/dummy-ref-core-fw/REF-STM32F4-fw.ioc",
        "dummy/dummy-ref-core-fw/Robot/actuators/ctrl_step/ctrl_step.cpp",
        "dummy/dummy-ref-core-fw/Robot/instances/dummy_robot.h",
        "dummy/dummy-ref-core-fw/Robot/instances/dummy_robot.cpp",
        "dummy/dummy-ref-core-fw/UserApp/protocols/can_protocol.cpp",
        "dummy/dummy-ref-core-fw/UserApp/protocols/ascii_protocol.cpp",
        "dummy/dummy-ref-core-fw/Core/Inc/main.h", "dummy/dummy-ref-core-fw/Core/Src/gpio.c",
    ]
    for project in ["dummy-35motor-fw", "dummy-42motor-fw"]:
        for suffix in ["UserApp/protocols/interface_can.cpp", "UserApp/main.cpp", "UserApp/configurations.h",
                       "Ctrl/Motor/motor.h", "Ctrl/Motor/motion_planner.h", "Ctrl/Motor/motion_planner.cpp",
                       "Ctrl/Sensor/Encoder/mt6816_base.h", "Port/mt6816_stm32.cpp"]:
            source_paths.append(f"dummy/{project}/{suffix}")
    sources.extend(source_record(path, "源码或历史记录") for path in source_paths)
    # 原理图与PCB源文件仅建立索引和哈希，不把二进制目录清单当成电路连通性审查。
    for path in sorted((ROOT / "1.Hardware").rglob("*")):
        if path.suffix.lower() in {".schdoc", ".pcbdoc"}:
            sources.append(source_record(path.relative_to(ROOT).as_posix(), "原理图或PCB源文件索引"))
    for board, name in [("35", "35motor11230010"), ("42", "42motor11230010")]:
        sources.append(source_record(f"out/{board}/{name}/{name}.bin", "归档固件候选；不是本日板上镜像匹配"))
    result = {"boards": summaries, "sources": sources,
              "scope": "离线读取BOM、源码、历史记录及归档文件；未连接设备、烧录或执行运动"}
    (FOLDER / "来源与数量核对.json").write_text(
        json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(json.dumps({"BOM条目": len(bom_rows), "节点换算": len(unit_rows), "来源文件": len(sources)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
