"""生成测试数据阅读副本与离线索引，原始文件保持逐字节不变。"""

import argparse
import csv
from datetime import datetime
import hashlib
import io
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import time
from urllib.parse import quote
import xml.etree.ElementTree as ET


VERSION = "1.0.1"
TEXT_SUFFIXES = {
    ".json", ".jsonl", ".ndjson", ".har", ".xml", ".log", ".txt", ".csv", ".tsv",
    ".yaml", ".yml", ".toml", ".md", ".ini", ".cfg", ".info", ".out", ".err",
}
ATTACHMENTS = {".db", ".sqlite", ".sqlite3", ".zip", ".gz", ".7z", ".pdf", ".xlsx", ".docx", ".png", ".jpg", ".jpeg"}
EXCLUDED = (
    "**/.git/**", "**/node_modules/**", "**/.venv/**", "**/venv/**", "**/__pycache__/**",
    ".ros-editor/**", "**/build/**", "**/build-*/**", "**/cmake-build-*/**",
    "**/dist/**", "**/dist-*/**", "**/target/**", "**/.pytest_cache/**",
    "**/MonoBleedingEdge/**", "**/Library/**", "**/site-packages/**", "数据阅读/**",
)
JSON_TOKEN = re.compile(r'"(?:[^"\\]|\\.)*"|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null|NaN|-?Infinity|[{}\[\],:]', re.DOTALL)
JSONC_TOKEN = re.compile(r'//[^\r\n]*|/\*.*?\*/|' + JSON_TOKEN.pattern, re.DOTALL)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def decode(data):
    if data.startswith((b"\xff\xfe", b"\xfe\xff")):
        return data.decode("utf-16"), "UTF-16"
    try:
        return data.decode("utf-8-sig"), "UTF-8"
    except UnicodeDecodeError:
        return data.decode("gb18030"), "GB18030"


def json_tokens(text):
    tokens = []
    end = 0
    for match in JSON_TOKEN.finditer(text):
        if text[end:match.start()].strip():
            raise ValueError("JSON 含有无法识别的内容")
        tokens.append(match.group())
        end = match.end()
    if text[end:].strip():
        raise ValueError("JSON 末尾含有无法识别的内容")
    return tokens


def pretty_json(text):
    """仅改变字符串外的空白，保留数字写法、转义及重复键。"""
    value = json.loads(text)
    tokens = json_tokens(text)
    output = []
    level = 0
    for index, token in enumerate(tokens):
        previous = tokens[index - 1] if index else ""
        following = tokens[index + 1] if index + 1 < len(tokens) else ""
        if token in ("{", "["):
            output.append(token)
            level += 1
            if following not in ("}", "]"):
                output.append("\n" + "  " * level)
        elif token in ("}", "]"):
            level -= 1
            if previous not in ("{", "["):
                output.append("\n" + "  " * level)
            output.append(token)
        elif token == ",":
            output.append(",\n" + "  " * level)
        elif token == ":":
            output.append(": ")
        else:
            output.append(token)
    formatted = "".join(output)
    if json_tokens(formatted) != tokens:
        raise AssertionError("格式化改变了 JSON 字段或数值")
    return formatted, value


def pretty_xml(text):
    """只展开标签间的空白，不重写属性、实体、命名空间或混合文本。"""
    ET.fromstring(text)
    pieces = re.split(r'(<!--.*?-->|<!\[CDATA\[.*?\]\]>|<[^>"\']*(?:(?:"[^"]*"|\'[^\']*\')[^>"\']*)*>)', text, flags=re.DOTALL)
    level = 0
    output = []
    for index, piece in enumerate(pieces):
        if not piece:
            continue
        if piece.startswith("</"):
            level = max(0, level - 1)
        if piece.startswith("<"):
            before = pieces[index - 1] if index else ""
            if output and not before.strip():
                output.append("\n" + "  " * level)
            output.append(piece)
            if not piece.startswith(("</", "<!", "<?")) and not piece.endswith("/>"):
                level += 1
        elif piece.strip():
            output.append(piece)
    formatted = "".join(output)
    if re.sub(r">\s+<", "><", formatted).strip() != re.sub(r">\s+<", "><", text).strip():
        raise ValueError("XML 包含复杂混合文本，保留原文显示")
    ET.fromstring(formatted)
    return formatted


def detect_format(text, suffix):
    """按内容识别扩展名为 JSON 的逐行记录和带注释配置。"""
    if suffix not in (".json", ".har"):
        return suffix.lstrip(".")
    try:
        json.loads(text)
        return "json"
    except ValueError:
        pass
    lines = [line for line in text.splitlines() if line.strip()]
    try:
        if len(lines) > 1:
            for line in lines:
                json.loads(line)
            return "jsonl"
    except ValueError:
        pass
    tokens = []
    end = 0
    for match in JSONC_TOKEN.finditer(text):
        if text[end:match.start()].strip():
            return "json"
        token = match.group()
        if not token.startswith(("//", "/*")):
            tokens.append(token)
        end = match.end()
    if text[end:].strip():
        return "json"
    clean = [token for index, token in enumerate(tokens)
             if not (token == "," and index + 1 < len(tokens) and tokens[index + 1] in ("}", "]"))]
    try:
        json.loads(" ".join(clean))
        return "jsonc"
    except ValueError:
        return "json"


def metadata(value):
    if not isinstance(value, dict):
        return "", ""
    fields = []
    timestamp = ""
    for key in ("at", "timestamp", "recorded_at", "time", "method", "path", "command", "event", "kind", "status", "elapsed_ms"):
        item = value.get(key)
        if item is not None and not isinstance(item, (list, dict)):
            fields.append(f"{key}: {item}")
            if not timestamp and key in ("at", "timestamp", "recorded_at", "time"):
                timestamp = str(item)
    request = value.get("request")
    if isinstance(request, dict) and request.get("command") is not None:
        fields.append("command: " + str(request["command"]))
    return " · ".join(fields), timestamp


def write_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def write_script(path, name, value):
    # 独立脚本文件支持 file:// 离线读取，不需要服务器或网络请求。
    path.write_text(name + "(" + json.dumps(value, ensure_ascii=False, separators=(",", ":")) + ");\n", encoding="utf-8")


def discover(root):
    command = ["rg", "--files", "--hidden", "--no-ignore"]
    for pattern in EXCLUDED:
        command.extend(["-g", "!" + pattern])
    result = subprocess.run(command, cwd=root, capture_output=True, text=True, encoding="utf-8", check=True)
    tracked = set(subprocess.check_output(["git", "ls-files", "-z"], cwd=root).decode("utf-8").split("\0"))
    for name in sorted(result.stdout.splitlines(), key=str.casefold):
        path = Path(name)
        relative = path.as_posix()
        if path.suffix.lower() in TEXT_SUFFIXES | ATTACHMENTS:
            yield relative, relative in tracked


def binary_reader(raw, folder, row, detail):
    """无法可靠解码时展示完整字节，不猜测或替换中文字符。"""
    folder.mkdir(parents=True)
    entries = []
    checksum = hashlib.sha256()
    for offset in range(0, len(raw), 800):
        lines = []
        for start in range(offset, min(offset + 800, len(raw)), 16):
            block = raw[start:start + 16]
            ascii_text = "".join(chr(value) if 32 <= value <= 126 else "." for value in block)
            lines.append(f"{start:08x} | {block.hex(' '):47} | {ascii_text}")
        body = "\n".join(lines)
        checksum.update(body.encode("utf-8"))
        entries.append({"number": len(entries) + 1, "label": f"字节偏移 {offset} 起", "summary": "偏移量 | 原始字节十六进制 | 可打印 ASCII", "text": body})
    pages = 0
    for offset in range(0, len(entries), 100):
        pages += 1
        write_script(folder / f"page-{pages}.js", "window.receivePage", {"records": entries[offset:offset + 100]})
    row.update(state="编码待人工检查", detail=detail, encoding="原始字节", detected_format="hex",
               records=len(entries), pages=pages, errors=[], downloads=[""] * pages,
               record_sha256=checksum.hexdigest(), reader=f"reader.html?id={row['id']}")


def convert_file(source, folder, row, page_size):
    before = source.stat()
    raw = source.read_bytes()
    row.update(bytes=len(raw), sha256=digest(raw), modified_ns=before.st_mtime_ns)
    if source.suffix.lower() not in TEXT_SUFFIXES:
        row.update(state="附件原格式", records=0, pages=0)
        return
    if source.suffix.lower() == ".log" and "EBWebView" in source.parts:
        row.update(state="浏览器二进制附件", records=0, pages=0)
        return
    try:
        text, encoding = decode(raw)
        if "\x00" in text:
            raise ValueError("内容含二进制字符")
    except (UnicodeError, ValueError) as error:
        binary_reader(raw, folder, row, str(error))
        return
    row["encoding"] = encoding
    folder.mkdir(parents=True)
    entries = []
    errors = []
    downloads = []
    times = []
    page_count = 0
    count = 0
    detected = detect_format(text, source.suffix.lower())
    row["detected_format"] = detected
    sequence = detected in ("jsonl", "ndjson")
    record_digest = hashlib.sha256()

    def flush():
        nonlocal page_count
        if not entries:
            return
        page_count += 1
        write_script(folder / f"page-{page_count}.js", "window.receivePage", {"records": entries})
        if sequence and all(not item.get("error") for item in entries):
            formatted = "[\n" + ",\n".join("\n".join("  " + line for line in item["text"].splitlines()) for item in entries) + "\n]\n"
            filename = f"records-{page_count}.json"
            (folder / filename).write_text(formatted, encoding="utf-8")
            downloads.append(filename)
        else:
            downloads.append("")
        entries.clear()

    def append(body, label, summary="", error="", cells=None):
        nonlocal count
        count += 1
        entry = {"number": count, "label": label, "summary": summary, "text": body}
        if error:
            entry["error"] = error
        if cells is not None:
            entry["cells"] = cells
        entries.append(entry)
        record_digest.update(body.encode("utf-8"))
        if len(entries) >= page_size:
            flush()

    suffix = source.suffix.lower()
    lines = text.splitlines()
    if detected == "jsonc":
        # 注释配置保留全部中文注释、原始缩进与换行。
        (folder / "formatted.jsonc").write_text(text, encoding="utf-8", newline="\n")
        row["formatted"] = "formatted.jsonc"
        for offset in range(0, len(lines), 100):
            append("\n".join(lines[offset:offset + 100]), f"配置行 {offset + 1} 起")
    elif detected == "json":
        try:
            formatted, value = pretty_json(text)
            (folder / "formatted.json").write_text(formatted + "\n", encoding="utf-8", newline="\n")
            summary, stamp = metadata(value)
            if stamp:
                times.append(stamp)
            if len(formatted) <= 200000:
                append(formatted, "完整 JSON", summary)
            else:
                pretty_lines = formatted.splitlines()
                for offset in range(0, len(pretty_lines), 150):
                    append("\n".join(pretty_lines[offset:offset + 150]), f"格式化行 {offset + 1}—{min(offset + 150, len(pretty_lines))}")
            row["formatted"] = "formatted.json"
        except (ValueError, RecursionError) as error:
            errors.append({"line": 1, "error": str(error)})
            for offset in range(0, len(lines), 50):
                append("\n".join(lines[offset:offset + 50]), f"原文行 {offset + 1} 起", error="JSON 解析异常，完整保留原文")
    elif sequence:
        for number, line in enumerate(lines, 1):
            if not line.strip():
                continue
            try:
                formatted, value = pretty_json(line)
                summary, stamp = metadata(value)
                if stamp:
                    times.append(stamp)
                append(formatted, f"原文第 {number} 行", summary)
            except (ValueError, RecursionError) as error:
                errors.append({"line": number, "error": str(error)})
                append(line, f"原文第 {number} 行", error="记录解析异常，完整保留原文")
    elif suffix in (".csv", ".tsv"):
        csv.field_size_limit(16 * 1024 * 1024)
        try:
            reader = csv.reader(io.StringIO(text, newline=""), delimiter="\t" if suffix == ".tsv" else ",", strict=True)
            for number, cells in enumerate(reader, 1):
                append(json.dumps(cells, ensure_ascii=False, indent=2), f"第 {number} 行", cells=cells)
        except csv.Error as error:
            errors.append({"line": reader.line_num, "error": str(error)})
            append(text, "CSV 原文备查", error="CSV 解析异常，完整保留原文")
    elif suffix == ".xml":
        try:
            formatted = pretty_xml(text)
            (folder / "formatted.xml").write_text(formatted + "\n", encoding="utf-8", newline="\n")
            row["formatted"] = "formatted.xml"
        except (ValueError, ET.ParseError) as error:
            formatted = text
            errors.append({"line": 1, "error": str(error)})
        pretty_lines = formatted.splitlines()
        for offset in range(0, len(pretty_lines), 100):
            append("\n".join(pretty_lines[offset:offset + 100]), f"显示行 {offset + 1} 起")
    else:
        # 日志内独占一行的 JSON 同样展开，其余文本保持内容和顺序。
        pending = []
        start = 1
        for number, line in enumerate(lines, 1):
            if line.lstrip().startswith(("{", "[")):
                try:
                    formatted, value = pretty_json(line)
                except (ValueError, RecursionError):
                    pass
                else:
                    if pending:
                        append("\n".join(pending), f"原文行 {start}—{number - 1}")
                        pending.clear()
                    summary, stamp = metadata(value)
                    if stamp:
                        times.append(stamp)
                    append(formatted, f"原文第 {number} 行", summary)
                    start = number + 1
                    continue
            if not pending:
                start = number
            pending.append(line)
            if len(pending) == 50:
                append("\n".join(pending), f"原文行 {start}—{number}")
                pending.clear()
        if pending:
            append("\n".join(pending), f"原文行 {start} 起")
    flush()
    row.update(records=count, pages=page_count, errors=errors, state="含异常，原文保留" if errors else "已生成阅读版", record_sha256=record_digest.hexdigest(), downloads=downloads)
    if times:
        row.update(first_time=times[0], last_time=times[-1])
    row["reader"] = f"reader.html?id={row['id']}"
    after = source.stat()
    row["changed_during_read"] = before.st_mtime_ns != after.st_mtime_ns or before.st_size != after.st_size


def build(root, output, page_size):
    if output.exists():
        raise ValueError("输出目录已存在，请使用新的批次目录，原批次不会被覆盖")
    files = list(discover(root))
    output.mkdir(parents=True)
    assets = Path(__file__).parent / "assets"
    for name in ("index.html", "reader.html", "style.css", "catalog.js", "reader.js"):
        shutil.copy2(assets / name, output / ("索引.html" if name == "index.html" else name))
    rows = []
    started = time.monotonic()
    for index, (relative, tracked) in enumerate(files, 1):
        identity = digest(relative.encode("utf-8"))[:20]
        source = root / relative
        row = {"id": identity, "path": relative, "type": source.suffix.lower().lstrip("."), "tracked": tracked,
               "source": quote(Path(os.path.relpath(source, output)).as_posix(), safe="/:")}
        convert_file(source, output / "files" / identity, row, page_size)
        rows.append(row)
        if index % 100 == 0:
            print(f"已处理 {index}/{len(files)} 个文件，用时 {time.monotonic() - started:.1f} 秒", flush=True)
    changed = []
    for row in rows:
        actual = digest((root / row["path"]).read_bytes())
        if actual != row["sha256"]:
            changed.append(row["path"])
    summary = {
        "version": VERSION, "created_at": datetime.now().astimezone().isoformat(),
        "files": len(rows), "readers": sum(bool(row.get("reader")) for row in rows),
        "records": sum(row["records"] for row in rows), "pages": sum(row["pages"] for row in rows),
        "source_bytes": sum(row["bytes"] for row in rows),
        "error_files": sum(bool(row.get("errors")) for row in rows),
        "encoding_errors": sum(row["state"] == "编码待人工检查" for row in rows),
        "source_changes": changed, "excluded": EXCLUDED,
    }
    write_json(output / "manifest.json", {"summary": summary, "files": rows})
    write_script(output / "catalog-data.js", "window.receiveCatalog", {"summary": summary, "files": rows})
    (output / "异常清单.md").write_text("# 格式化异常清单\n\n" + "\n".join(
        f"- `{row['path']}`：{row.get('detail') or json.dumps(row.get('errors'), ensure_ascii=False)}"
        for row in rows if row.get("errors") or row["state"] == "编码待人工检查"
    ) + "\n", encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return summary


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path.cwd())
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--page-size", type=int, default=100)
    args = parser.parse_args()
    if not 1 <= args.page_size <= 500:
        parser.error("每页记录数必须在1到500之间")
    build(args.root.resolve(), args.output.resolve(), args.page_size)


if __name__ == "__main__":
    main()
