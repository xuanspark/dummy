"""使用内存串口验证事务匹配、超时和断线；不连接真实设备。"""

import queue
import json
from pathlib import Path
import threading
import time
from types import SimpleNamespace

import pytest

from robot_link.transport import SerialLink
from robot_link import transport


class MemorySerial:
    def __init__(self, *args, **kwargs):
        self.incoming = queue.Queue()
        self.writes = []
        self.closed = False

    def read(self, size):
        try:
            value = self.incoming.get(timeout=0.05)
        except queue.Empty:
            return b""
        if isinstance(value, Exception):
            raise value
        return value

    def write(self, value):
        self.writes.append(value)

    def feed(self, value):
        for number in value.encode():
            self.incoming.put(bytes([number]))

    def close(self):
        self.closed = True


@pytest.fixture
def link(tmp_path):
    value = SerialLink("memory", 115200, tmp_path, serial_factory=MemorySerial)
    yield value
    value.close()


def test_out_of_order_replies_and_multiline_terminal(link):
    first = link.begin("#STATUS")
    second = link.begin("#GETJPOS")
    link.connection.feed(f"R:{second['id']} GetJPos OK 1 2 3 4 5 6\n")
    link.connection.feed(f"R:{first['id']} Status OK STATE:NORMAL\n")
    assert link.finish(second, 1)["lines"] == ["GetJPos OK 1 2 3 4 5 6"]
    assert not first["done"].is_set()
    link.connection.feed(f"R:{first['id']} Status End\n")
    assert len(link.finish(first, 1)["lines"]) == 2
    assert not link.pending
    assert (link.output.name.endswith("serial.jsonl"))


def test_timeout_does_not_retry_and_late_reply_cannot_match_next(link):
    first = link.begin("!HOME")
    with pytest.raises(TimeoutError):
        link.finish(first, 0.01)
    second = link.begin("#GETSPEED")
    link.connection.feed(f"R:{first['id']} Home OK\n")
    link.connection.feed(f"R:{second['id']} GetSpeed OK SPEED:5\n")
    assert link.finish(second, 1)["command"] == "#GETSPEED"
    assert len(link.connection.writes) == 2
    assert not link.pending


def test_disconnect_wakes_pending_and_rejects_new_write(link):
    item = link.begin("!HOME")
    link.connection.incoming.put(OSError("unplugged"))
    with pytest.raises(ConnectionError):
        link.finish(item, 1)
    with pytest.raises(ConnectionError):
        link.begin("!HOME")


def test_requested_close_interrupts_read_without_false_hardware_alarm(tmp_path):
    waiting = threading.Event()

    class BlockingSerial(MemorySerial):
        def read(self, size):
            waiting.set()
            raise self.incoming.get(timeout=2)

        def close(self):
            self.incoming.put(OSError("read interrupted by close"))

    link = SerialLink("memory", 115200, tmp_path, serial_factory=BlockingSerial)
    require_reply = link.begin("#STATUS")
    assert waiting.wait(1)
    link.close()
    with pytest.raises(ConnectionError, match="串口已关闭"):
        link.finish(require_reply, 0)
    assert not link.error
    assert not any(row["direction"] == "error" for row in link.logs()["entries"])


def test_reboot_ack_survives_an_immediate_disconnect(link):
    item = link.begin("#REBOOT 0")
    link.connection.feed(f"R:{item['id']} Reboot OK\n")
    link.connection.incoming.put(OSError("unplugged"))
    link.reader.join(1)
    assert link.error
    assert link.finish(item, 0)["lines"] == ["Reboot OK"]


def test_posix_exclusive_open_failure_does_not_fall_back(tmp_path, monkeypatch):
    calls = []

    def occupied(*args, **options):
        calls.append(options)
        raise transport.serial.SerialException("already locked")

    monkeypatch.setattr(transport, "os", SimpleNamespace(name="posix"))
    monkeypatch.setattr(transport.serial, "Serial", occupied)
    with pytest.raises(ConnectionError, match="占用"):
        SerialLink("memory", 115200, tmp_path)
    assert len(calls) == 1 and calls[0]["exclusive"] is True


def test_replaced_or_error_is_not_success(link):
    item = link.begin("!HOME")
    link.connection.feed(f"R:{item['id']} Home Replaced MODE:2\n")
    with pytest.raises(ValueError):
        link.finish(item, 1)


@pytest.mark.parametrize("command", ["", "!HOME\n!START", "!HOME\x00", "中文"])
def test_invalid_wire_command_never_written(link, command):
    with pytest.raises(ValueError):
        link.begin(command)
    assert not link.connection.writes


def test_poll_source_and_raw_events_are_preserved_after_completion(link):
    item = link.begin("#GETJPOS", source="poll")
    link.connection.feed(f"R:{item['id']} GetJPos OK 0 0 90 0 0 0\n")
    link.finish(item, 1)
    # 已完成事务再次返回时仍识别为轮询，不能在页面误显示为用户操作。
    following = link.begin("#GETSPEED")
    link.connection.feed(f"R:{item['id']} GetJPos OK 0 0 90 0 0 0\n")
    link.connection.feed(f"R:{following['id']} GetSpeed OK SPEED:5\n")
    link.finish(following, 1)
    batch = link.logs()
    assert batch["session_id"] == link.session_id
    poll_rows = [row for row in batch["entries"] if row["transaction_id"] == item["id"]]
    assert [row["direction"] for row in poll_rows] == ["tx", "rx", "rx"]
    assert all(row["source"] == "poll" for row in poll_rows)
    operation_rows = [row for row in batch["entries"] if row["transaction_id"] == following["id"]]
    assert all(row["source"] == "operation" for row in operation_rows)
    raw = [json.loads(line) for line in Path(link.output.name).read_text(encoding="utf-8").splitlines()]
    assert raw == batch["entries"]
    assert not link.logs(after=batch["cursor"])["entries"]


def test_embedded_stored_result_completes_original_transaction(link):
    motion = link.begin("&0,0,90,0,0,0,5", source="jog")
    poll = link.begin("#STATUS", source="poll")
    link.connection.feed(
        f"R:{poll['id']} FAULT:none NODE:0 AGE_MS:0 ERROR_DEG:0.00 FINISHED:0 "
        f"STR:{motion['id']} Move OK STATE:NORMAL\n"
    )
    assert link.finish(motion, 1)["lines"] == ["Move OK STATE:NORMAL"]
    assert not poll["done"].is_set()
    link.connection.feed(f"R:{poll['id']} Status End\n")
    poll_result = link.finish(poll, 1)
    assert poll_result["lines"][-1] == "Status End"
    assert all("STR:" not in line for line in poll_result["lines"])
    entries = link.logs()["entries"]
    recovered = [row for row in entries if row["transaction_id"] == motion["id"]]
    assert any(row["text"] == f"R:{motion['id']} Move OK STATE:NORMAL" for row in recovered)
    assert all(row["source"] == "jog" for row in recovered)


def test_failed_poll_records_error_without_retry(link):
    item = link.begin("#STATUS", source="poll")
    with pytest.raises(TimeoutError):
        link.finish(item, 0.01)
    row = link.logs()["entries"][-1]
    assert row["direction"] == "error" and row["source"] == "poll"
    assert row["transaction_id"] == item["id"]
    assert len(link.connection.writes) == 1
