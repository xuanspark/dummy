"""独立复核阅读副本的记录、中文和数值，并检查原件哈希。"""

import argparse
import csv
import hashlib
import io
import json
from pathlib import Path
import re
import sys

if not __package__:
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from devtools.data_reader.build import decode, digest, json_tokens, write_json


def verify(root, output):
    csv.field_size_limit(16 * 1024 * 1024)
    manifest = json.loads((output / "manifest.json").read_text(encoding="utf-8"))
    report = {"files": 0, "pages": 0, "records": 0, "json_records_verified": 0, "csv_rows_verified": 0, "changed_sources": [], "failures": []}
    for row in manifest["files"]:
        report["files"] += 1
        source = root / row["path"]
        raw = source.read_bytes()
        same = digest(raw) == row["sha256"]
        if not same:
            report["changed_sources"].append(row["path"])
        if not row.get("reader"):
            continue
        try:
            folder = output / "files" / row["id"]
            record_hash = hashlib.sha256()
            count = 0
            hexadecimal = row.get("detected_format") == "hex"
            original = decode(raw)[0] if same and not hexadecimal else ""
            byte_offset = 0
            plain_lines = iter(original.splitlines())
            plain = row.get("detected_format", row["type"]) not in ("jsonl", "ndjson", "csv", "tsv", "xml", "hex") and not row.get("formatted")
            source_records = iter(line for line in original.splitlines() if line.strip())
            csv_rows = iter(csv.reader(io.StringIO(original, newline=""), delimiter="\t" if row["type"] == "tsv" else ",", strict=True))
            for page in range(1, row["pages"] + 1):
                script = (folder / f"page-{page}.js").read_text(encoding="utf-8")
                assert script.startswith("window.receivePage(") and script.endswith(");\n")
                records = json.loads(script[len("window.receivePage("):-3])["records"]
                report["pages"] += 1
                download = row["downloads"][page - 1]
                if download:
                    pretty = (folder / download).read_text(encoding="utf-8")
                    json.loads(pretty)
                    expected = "[" + ",".join(record["text"] for record in records) + "]"
                    assert json_tokens(pretty) == json_tokens(expected)
                for record in records:
                    count += 1
                    assert record["number"] == count
                    record_hash.update(record["text"].encode("utf-8"))
                    if same and hexadecimal:
                        for line in record["text"].splitlines():
                            address, encoded, _ = line.split(" | ", 2)
                            block = bytes.fromhex(encoded)
                            assert int(address, 16) == byte_offset
                            assert raw[byte_offset:byte_offset + len(block)] == block
                            byte_offset += len(block)
                    if same and plain:
                        if re.fullmatch(r"原文第 \d+ 行", record["label"]) and not record.get("error"):
                            assert json_tokens(next(plain_lines)) == json_tokens(record["text"])
                        else:
                            for line in record["text"].split("\n"):
                                assert next(plain_lines) == line
                    if same and row.get("detected_format", row["type"]) in ("jsonl", "ndjson"):
                        before = next(source_records)
                        if record.get("error"):
                            assert before == record["text"]
                        else:
                            assert json_tokens(before) == json_tokens(record["text"])
                            report["json_records_verified"] += 1
                    if same and row["type"] in ("csv", "tsv") and not row["errors"]:
                        assert next(csv_rows) == record["cells"]
                        report["csv_rows_verified"] += 1
            assert count == row["records"]
            assert record_hash.hexdigest() == row["record_sha256"]
            if same and plain:
                assert next(plain_lines, None) is None
            if same and hexadecimal:
                assert byte_offset == len(raw)
            report["records"] += count
            if same and row.get("detected_format", row["type"]) in ("jsonl", "ndjson"):
                assert next(source_records, None) is None
            if same and row["type"] in ("csv", "tsv") and not row["errors"]:
                assert next(csv_rows, None) is None
            if same and row.get("formatted") == "formatted.json":
                formatted = (folder / "formatted.json").read_text(encoding="utf-8")
                assert json_tokens(original) == json_tokens(formatted)
            if same and row.get("formatted") == "formatted.xml":
                formatted = (folder / "formatted.xml").read_bytes().decode("utf-8")
                assert re.sub(r">\s+<", "><", original).strip() == re.sub(r">\s+<", "><", formatted).strip()
            if same and row.get("formatted") == "formatted.jsonc":
                assert (folder / "formatted.jsonc").read_bytes().decode("utf-8") == original
        except Exception as error:
            report["failures"].append({"path": row["path"], "error": f"{type(error).__name__}: {error}"})
        if report["files"] % 300 == 0:
            print(f"已复核 {report['files']} 个文件、{report['records']} 条记录", flush=True)
    write_json(output / "verification.json", report)
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path.cwd())
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    result = verify(args.root.resolve(), args.output.resolve())
    raise SystemExit(bool(result["failures"] or result["changed_sources"]))
