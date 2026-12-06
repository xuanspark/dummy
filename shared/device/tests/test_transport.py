"""使用内存串口验证事务匹配、超时和断线；不连接真实设备。"""

import queue
import json
from pathlib import Path
import threading
import time

import pytest

from robot_link.transport import SerialLink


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


def test_failed_poll_records_error_without_retry(link):
    item = link.begin("#STATUS", source="poll")
    with pytest.raises(TimeoutError):
        link.finish(item, 0.01)
    row = link.logs()["entries"][-1]
    assert row["direction"] == "error" and row["source"] == "poll"
    assert row["transaction_id"] == item["id"]
    assert len(link.connection.writes) == 1
