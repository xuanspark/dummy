"""只读整理版说明、BOM和STEP装配关系，生成来源摘要；不修改原件。"""

from collections import Counter
import hashlib
import json
from pathlib import Path
import re

from openpyxl import load_workbook


BUNDLE = Path(__file__).resolve().parent
ROOT = BUNDLE.parents[2]
SOURCE = ROOT / "1.Dummy V2任同学整理"


def decode_step(value):
    return re.sub(r"\\X2\\([0-9A-Fa-f]+)\\X0\\",
                  lambda match: bytes.fromhex(match[1]).decode("utf-16-be"),
                  value.replace("''", "'"))


def strings(value):
    return [decode_step(item) for item in re.findall(r"'((?:[^']|'')*)'", value)]


def read_model(path):
    text = path.read_bytes().decode("utf-8", errors="replace")
    entities = {match[1]: (match[2], match[3]) for match in re.finditer(
        r"#(\d+)\s*=\s*(\w+)\s*\((.*?)\)\s*;", text, re.S)}
    products = {key: strings(value)[0] for key, (kind, value) in entities.items()
                if kind == "PRODUCT"}
    formations = {key: re.findall(r"#(\d+)", value)[-1]
                  for key, (kind, value) in entities.items()
                  if kind.startswith("PRODUCT_DEFINITION_FORMATION")}
    definitions = {key: formations[re.findall(r"#(\d+)", value)[0]]
                   for key, (kind, value) in entities.items()
                   if kind == "PRODUCT_DEFINITION"}
    edges = [re.findall(r"#(\d+)", value)[:2]
             for kind, value in entities.values()
             if kind == "NEXT_ASSEMBLY_USAGE_OCCURRENCE"]
    children = {}
    for parent, child in edges:
        children.setdefault(parent, []).append(child)
    roots = set(children) - {child for parent, child in edges}
    instances = []

    def walk(key, ancestors=(), trail=()):
        if key in ancestors:
            raise ValueError("装配树存在循环引用")
        name = products[definitions[key]]
        current = trail + (name,)
        if re.search(r"mini|min8|步进电机|同步带|同步轮|^J[1-6]$", name, re.I):
            instances.append({"definition": key, "name": name,
                              "assembly_path": list(current)})
        for child in children.get(key, []):
            walk(child, ancestors + (key,), current)

    for key in sorted(roots):
        walk(key)
    return {"path": path.relative_to(ROOT).as_posix(),
            "product_count": len(products), "assembly_edge_count": len(edges),
            "named_part_instances": dict(Counter(item["name"] for item in instances)),
            "selected_instances": instances,
            "method": "STEP产品名称与装配引用解析；非几何尺寸测量或实物识别"}


def read_firmware(path):
    text = path.read_text(encoding="utf-8-sig")
    rows = []
    for match in re.finditer(
            r"motorJ\[(\d)\]\s*=\s*new CtrlStepMotor\([^,]+,\s*\d+,\s*"
            r"(true|false),\s*(\d+),\s*(-?[\d.]+),\s*(-?[\d.]+)\)", text):
        if match[1] == "0":
            continue
        rows.append({"axis": "J" + match[1], "inverse": match[2] == "true",
                     "ratio": int(match[3]), "minimum": float(match[4]),
                     "maximum": float(match[5])})
    if len(rows) != 6:
        raise ValueError("六轴构造参数解析不完整")
    return {"path": path.relative_to(ROOT).as_posix(), "axes": rows,
            "kinematic_constructor": re.findall(r"new DOF6Kinematic\(([^)]+)\)", text)}


def main():
    models_folder = SOURCE / "4.Model/Dummy V2 版本 视频款"
    models = [read_model(models_folder / "Dummy-B v2装配体.step"),
              read_model(models_folder / "改版/Dummy-B.STEP")]
    for model in models:
        counts = model["named_part_instances"]
        if counts.get("普赢 减速机 minif-11-50") != 4 or counts.get("普赢min8-50 谐波减速器") != 1:
            raise ValueError("参考装配体减速器命名或数量不一致，请人工复核")
    workbook_path = SOURCE / "5.Bom/dummy V2版本_bom.xlsx"
    workbook = load_workbook(workbook_path, read_only=True, data_only=True)
    sheet = workbook["其它"]
    bom = [{"row": index, "item": values[0], "model": values[1], "quantity": values[2]}
           for index, values in enumerate(sheet.iter_rows(values_only=True), 1)
           if index > 1 and values[0]]
    workbook.close()
    relative_paths = ["README.md", "LICENSE", "1.Hardware/README.md", "2.Firmware/README.md",
                      "dummy使用指南v1.3.pdf", "5.Bom/dummy V2版本_bom.xlsx",
                      "2.Firmware/dummy-ref-core-fw/Robot/instances/dummy_robot.cpp",
                      "2.Firmware/dummy-ref-core-fw/Robot/instances/dummy_robot.h",
                      "4.Model/木子晓汶版本3D模型/README.md",
                      "4.Model/木子晓汶版本3D模型/latest/README.md",
                      "6.Docs/DH参数/dummy V2 版本 DH参数.png",
                      "6.Docs/减速器参数/mini8_parameters.JPG",
                      "6.Docs/减速器参数/mini11_parameters.JPG"]
    paths = [SOURCE / relative for relative in relative_paths]
    paths.extend(ROOT / model["path"] for model in models)
    current = ROOT / "dummy/dummy-ref-core-fw/Robot/instances/dummy_robot.cpp"
    paths.append(current)
    manifest = []
    for path in paths:
        data = path.read_bytes()
        manifest.append({"path": path.relative_to(ROOT).as_posix(), "bytes": len(data),
                         "sha256": hashlib.sha256(data).hexdigest()})
    report = {"scope": "参考设计核对；原件保留本地并排除Git；未连接设备或修改固件",
              "source_priority": "2026年12月5日用户要求以参考资料为准；此前实物口述降为历史说明",
              "bom": {"path": workbook_path.relative_to(ROOT).as_posix(),
                      "sheet": "其它", "rows": bom},
              "models": models,
              "firmware": [read_firmware(SOURCE / relative_paths[6]), read_firmware(current)],
              "sources": manifest}
    (BUNDLE / "整理版本来源核对.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(json.dumps({"来源文件": len(manifest), "装配产品数": [m["product_count"] for m in models],
                      "装配关系数": [m["assembly_edge_count"] for m in models]}, ensure_ascii=False))


if __name__ == "__main__":
    main()
