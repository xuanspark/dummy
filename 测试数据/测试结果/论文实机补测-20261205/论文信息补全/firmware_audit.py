"""离线核对构建产物和历史零偏原件，不连接调试器或设备。"""

import csv
from datetime import datetime
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess


BUNDLE = Path(__file__).resolve().parent
ROOT = BUNDLE.parents[2]
OUTPUT = BUNDLE / "固件与历史零偏核对"


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def preserve(source, target):
    if target.exists():
        if digest(source) != digest(target):
            raise ValueError("已有归档与来源不同，停止，不覆盖原件：" + str(target))
    else:
        shutil.copy2(source, target)


def write_csv(path, rows):
    with path.open("w", encoding="utf-8-sig", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(rows[0]), lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)


def main():
    OUTPUT.mkdir(exist_ok=True)
    images = []
    groups = [("REF", "out/ref/ref.11230014/ref.11230014"),
              ("35", "out/35/35motor11230010/35motor11230010"),
              ("42", "out/42/42motor11230010/42motor11230010")]
    for board, relative in groups:
        binary = ROOT / (relative + ".bin")
        elf = ROOT / (relative + ".elf")
        target_binary = OUTPUT / (board + ".bin")
        target_elf = OUTPUT / (board + ".elf")
        preserve(binary, target_binary)
        preserve(elf, target_elf)
        derived = OUTPUT / (board + "_from_elf.bin")
        if not derived.exists():
            subprocess.run(["E:/Gcc/bin/arm-none-eabi-objcopy.exe", "-O", "binary", str(elf), str(derived)],
                           check=True, capture_output=True, text=True)
        images.append({"板型": board, "构建路径": relative, "BIN字节数": binary.stat().st_size,
                       "BIN_SHA256": digest(binary), "ELF_SHA256": digest(elf),
                       "ELF导出BIN_SHA256": digest(derived), "文件一致": binary.read_bytes() == derived.read_bytes(),
                       "板上逐字节匹配": "本轮未读取板上镜像，未验证"})
    offsets = []
    for node in (6, 7):
        source = ROOT / f"test/results/stlink-j{node}-memory-20261122.log"
        target = OUTPUT / f"J{node}_memory_20261122.log"
        preserve(source, target)
        raw_log = source.read_bytes()
        encoding = "utf-16" if raw_log.startswith((b"\xff\xfe", b"\xfe\xff")) else "utf-8-sig"
        text = raw_log.decode(encoding)
        match = re.search(r"0x2000123c <boardConfig>:\s*0x([0-9a-fA-F]+)\s+0x([0-9a-fA-F]+)\s+0x([0-9a-fA-F]+)", text)
        if not match:
            raise ValueError("历史日志未找到配置头：" + str(source))
        config_state, actual_node, raw = (int(value, 16) for value in match.groups())
        if actual_node != node:
            raise ValueError("历史日志节点不匹配")
        offset = raw if raw < 2 ** 31 else raw - 2 ** 32
        offsets.append({"节点": f"J{node}", "读取日期": "2026-11-22", "配置状态": config_state,
                        "encoderHomeOffset": offset, "原始十六进制": "0x" + match.group(3),
                        "单位": "子板编码器原始偏移计数", "来源": str(source.relative_to(ROOT)).replace("\\", "/"),
                        "SHA256": digest(source), "当日重新读取": "否"})
    write_csv(OUTPUT / "固件构建核对.csv", images)
    write_csv(OUTPUT / "历史零偏关联.csv", offsets)
    inputs = [ROOT / "dummy/dummy-35motor-fw/UserApp/configurations.h",
              ROOT / "开发清单/实机测试记录.md", ROOT / "开发清单/固件信息清单-20261122.md"]
    manifest = [{"路径": str(path.relative_to(ROOT)).replace("\\", "/"),
                 "字节数": path.stat().st_size, "SHA256": digest(path)} for path in inputs]
    report = {"核对时间": datetime.now().astimezone().isoformat(), "范围": "离线文件核对，未连接调试器、未刷写",
              "固件": images, "历史零偏": offsets, "来源": manifest,
              "所有构建文件一致": all(row["文件一致"] for row in images)}
    (OUTPUT / "核对结果.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))
    raise SystemExit(0 if report["所有构建文件一致"] else 1)


if __name__ == "__main__":
    main()
