"""只读用户夹爪原件，保存文本摘录和来源哈希，不运行程序或刷写固件。"""

import hashlib
import json
from pathlib import Path
from xml.etree import ElementTree
from zipfile import ZipFile


def main():
    folder = Path(__file__).resolve().parent
    root = folder.parents[3]
    source = root / "线轨夹爪资料"
    document = source / "说明书.docx"
    namespace = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
    with ZipFile(document) as package:
        tree = ElementTree.fromstring(package.read("word/document.xml"))
    paragraphs = ["".join(node.text or "" for node in paragraph.findall(".//w:t", namespace))
                  for paragraph in tree.findall(".//w:p", namespace)]
    excerpt = "# 线轨夹爪说明书摘录\n\n来源：本地`线轨夹爪资料/说明书.docx`，按原文段落提取，不修改原件。\n\n"
    excerpt += "\n\n".join(paragraph for paragraph in paragraphs if paragraph.strip()) + "\n"
    destination = folder / "夹爪说明书摘录.md"
    if destination.exists():
        if destination.read_text(encoding="utf-8") != excerpt:
            raise ValueError("已有摘录与源文档不同，请另存新文件，不覆盖原摘录")
    else:
        with destination.open("x", encoding="utf-8", newline="\n") as stream:
            stream.write(excerpt)
    if destination.read_text(encoding="utf-8") != excerpt:
        raise ValueError("摘录回读不一致")
    inventory = []
    for path in sorted(source.rglob("*")):
        if path.is_file():
            data = path.read_bytes()
            inventory.append({"path": path.relative_to(root).as_posix(), "bytes": len(data),
                              "sha256": hashlib.sha256(data).hexdigest()})
    report = {"scope": "用户提供的本地原件；仅读取和哈希；未执行EXE或刷写BIN；本轮不整体提交原始资料目录",
              "document_paragraphs": len(paragraphs), "sources": inventory}
    (folder / "夹爪资料来源.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(json.dumps({"来源文件数": len(inventory), "说明书段落数": len(paragraphs)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
