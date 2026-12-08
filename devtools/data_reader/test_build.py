"""验证格式化不改写数据，并覆盖异常及分页边界。"""

import importlib.util
import json
from pathlib import Path
from typing import Any
import subprocess
import sys

import pytest

SPEC = importlib.util.spec_from_file_location("data_reader_build", Path(__file__).with_name("build.py"))
assert SPEC is not None and SPEC.loader is not None
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


def test_json_preserves_all_tokens():
    raw = '{"中文":"设备已确认","x":-0.0,"x":1e-09,"big":123456789012345678901,"escaped":"\\u4e2d","items":[{},[]]}'
    formatted, _ = MODULE.pretty_json(raw)
    assert MODULE.json_tokens(raw) == MODULE.json_tokens(formatted)
    assert "设备已确认" in formatted and "\\u4e2d" in formatted
    assert "1e-09" in formatted and "-0.0" in formatted
    assert "\n" in formatted


def test_invalid_json_is_not_silently_accepted():
    with pytest.raises(ValueError):
        MODULE.pretty_json('{"x":1,}')


def test_xml_preserves_entities_and_mixed_text():
    raw = '<?xml version="1.0"?><root><item name="中文">A &amp; B</item><p>你好<b>世界</b>！</p></root>'
    result = MODULE.pretty_xml(raw)
    assert '<p>你好<b>世界</b>！</p>' in result
    assert 'name="中文"' in result and 'A &amp; B' in result


def test_jsonl_keeps_bad_record_and_pages(tmp_path):
    source = tmp_path / "sample.jsonl"
    raw = '{"at":"2026-12-08","request":{"command":"#GETJPOS"},"text":"中文"}\n\nnot-json\n{"x":-0.0}\n'
    source.write_text(raw, encoding="utf-8")
    row: dict[str, Any] = {"id": "sample"}
    folder = tmp_path / "readable"
    MODULE.convert_file(source, folder, row, 2)
    assert source.read_text(encoding="utf-8") == raw
    assert row["records"] == 3 and row["pages"] == 2
    assert row["errors"][0]["line"] == 3
    assert row["downloads"] == ["", "records-2.json"]
    assert json.loads((folder / "records-2.json").read_text(encoding="utf-8")) == [{"x": -0.0}]
    assert "not-json" in (folder / "page-1.js").read_text(encoding="utf-8")


def test_csv_multiline_cell_is_preserved(tmp_path):
    source = tmp_path / "sample.csv"
    source.write_bytes('name,text\n"中文","第一行\n第二行"\n'.encode("utf-8"))
    folder = tmp_path / "readable"
    row = {"id": "sample"}
    MODULE.convert_file(source, folder, row, 100)
    script = (folder / "page-1.js").read_text(encoding="utf-8")
    payload = json.loads(script[len("window.receivePage("):-3])
    assert payload["records"][1]["cells"] == ["中文", "第一行\n第二行"]


def test_utf16_and_empty_files(tmp_path):
    source = tmp_path / "sample.json"
    source.write_text('{"中文":true}', encoding="utf-16")
    row = {"id": "sample"}
    MODULE.convert_file(source, tmp_path / "one", row, 100)
    assert row["encoding"] == "UTF-16" and not row["errors"]
    empty = tmp_path / "empty.log"
    empty.write_bytes(b"")
    row = {"id": "empty"}
    MODULE.convert_file(empty, tmp_path / "two", row, 100)
    assert row["records"] == row["pages"] == 0


def test_content_detection_and_comments(tmp_path):
    raw = '{\n // 中文注释\n "url": "http://example.test",\n "name": "中文",\n}\n'
    assert MODULE.detect_format(raw, ".json") == "jsonc"
    assert MODULE.detect_format('{"x":1}\n{"x":2}', ".json") == "jsonl"
    source = tmp_path / "launch.json"
    source.write_bytes(raw.encode("utf-8"))
    row: dict[str, Any] = {"id": "sample"}
    folder = tmp_path / "readable"
    MODULE.convert_file(source, folder, row, 100)
    assert not row["errors"]
    assert (folder / "formatted.jsonc").read_bytes().decode("utf-8") == raw


def test_xml_download_preserves_embedded_crlf(tmp_path):
    raw = '<root><item>first\r\nsecond</item></root>'
    source = tmp_path / "sample.xml"
    source.write_bytes(raw.encode("utf-8"))
    row: dict[str, Any] = {"id": "sample"}
    folder = tmp_path / "readable"
    MODULE.convert_file(source, folder, row, 100)
    assert b"first\r\nsecond" in (folder / "formatted.xml").read_bytes()
    assert b"\r\r\n" not in (folder / "formatted.xml").read_bytes()


def test_browser_binary_log_is_attachment(tmp_path):
    source = tmp_path / "EBWebView" / "000003.log"
    source.parent.mkdir()
    source.write_bytes(b"\x00\xff\x80")
    row: dict[str, Any] = {"id": "sample"}
    MODULE.convert_file(source, tmp_path / "readable", row, 100)
    assert row["state"] == "浏览器二进制附件"
    assert "reader" not in row


def test_independent_verifier_detects_source_changes(tmp_path):
    output = tmp_path / "output"
    output.mkdir()
    samples = {
        "sequence.json": '{"x":1}\n{"x":2}\n',
        "mixed.log": '开始\n{"状态":"正常"}\n结束\n',
        "result.xml": '<root><item>first\r\nsecond</item></root>',
    }
    rows = []
    for index, (name, content) in enumerate(samples.items()):
        source = tmp_path / name
        source.write_bytes(content.encode("utf-8"))
        row: dict[str, Any] = {"id": str(index), "path": name, "type": source.suffix[1:]}
        MODULE.convert_file(source, output / "files" / str(index), row, 100)
        rows.append(row)
    binary = tmp_path / "binary.log"
    binary.write_bytes(b"OpenOCD\x00\xff\x80")
    row = {"id": "binary", "path": "binary.log", "type": "log"}
    MODULE.convert_file(binary, output / "files" / "binary", row, 100)
    assert row["detected_format"] == "hex"
    rows.append(row)
    MODULE.write_json(output / "manifest.json", {"files": rows})
    command = [sys.executable, "-X", "utf8", str(Path(__file__).with_name("verify.py")), "--root", str(tmp_path), "--output", str(output)]
    result = subprocess.run(command, capture_output=True, text=True, encoding="utf-8")
    assert result.returncode == 0, result.stdout + result.stderr
    (tmp_path / "mixed.log").write_bytes(b"changed")
    result = subprocess.run(command, capture_output=True, text=True, encoding="utf-8")
    assert result.returncode == 1
    report = json.loads((output / "verification.json").read_text(encoding="utf-8"))
    assert report["changed_sources"] == ["mixed.log"]
