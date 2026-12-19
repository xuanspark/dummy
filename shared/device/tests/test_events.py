"""验证日志推送与慢服务隔离；不连接真实设备。"""

import asyncio
import threading
from types import SimpleNamespace

from robot_link.catalog import command_catalog
from robot_link.device import QUERIES, validate_command
from robot_link.events import DeviceLogStream


def test_catalog_examples_match_backend_validator():
    commands = command_catalog()["commands"]
    assert len({row["name"] for row in commands}) == len(commands)
    for row in commands:
        validate_command(row["example"])
        assert row["readonly"] == (row["name"] in QUERIES)
    assert "#GET_DCE" not in {row["name"] for row in commands}
    assert "#GETLPOS" not in {row["name"] for row in commands}


def test_slow_logs_do_not_block_status_or_duplicate_reads():
    async def run():
        entered, release = threading.Event(), threading.Event()
        calls = []

        def operation(name, payload):
            calls.append((name, payload))
            entered.set()
            release.wait(2)
            return {"session_id": "a", "cursor": 1, "entries": [{"seq": 1}]}

        stream = DeviceLogStream()
        runtime = SimpleNamespace(device_operation=operation)
        status = {"connected": True, "log_session_id": "a"}
        try:
            assert stream.poll(runtime, status) is None
            await asyncio.wait_for(asyncio.to_thread(entered.wait), 1)
            pending = stream.pending
            for _ in range(10):
                assert stream.poll(runtime, status) is None
                assert stream.pending is pending
            assert len(calls) == 1
            release.set()
            await pending
            assert stream.poll(runtime, status)["cursor"] == 1
            assert stream.cursor == 1
        finally:
            release.set()
            stream.close()
    asyncio.run(run())


def test_session_switch_discards_late_old_batch():
    async def run():
        stream = DeviceLogStream()
        runtime = SimpleNamespace(device_operation=lambda name, payload: {
            "session_id": "b", "cursor": 1, "entries": [{"seq": 1, "text": "new"}],
        })
        stream.status_session = "a"
        stream.session, stream.cursor = "a", 90
        stream.pending = asyncio.get_running_loop().create_future()
        stream.pending.set_result(("a", 90, {"session_id": "a", "cursor": 91, "entries": [{"seq": 91}]}))
        try:
            status = {"connected": True, "log_session_id": "b"}
            assert stream.poll(runtime, status) is None
            assert stream.cursor == 0
            await stream.pending
            assert stream.poll(runtime, status)["entries"] == [{"seq": 1, "text": "new"}]
        finally:
            stream.close()
    asyncio.run(run())


def test_read_errors_can_retry_and_close_consumes_finished_error():
    async def run():
        stream = DeviceLogStream()
        runtime = SimpleNamespace(device_operation=lambda *args: None)
        status = {"simulation": True}
        stream.pending = asyncio.get_running_loop().create_future()
        stream.pending.set_exception(ConnectionError("offline"))
        assert stream.poll(runtime, status) is None
        assert stream.pending is None
        stream.pending = asyncio.get_running_loop().create_future()
        stream.pending.set_exception(TimeoutError("late"))
        stream.close()
        assert stream.pending is None
    asyncio.run(run())
