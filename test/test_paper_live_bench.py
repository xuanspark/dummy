"""离线核验计时链路兼容事务来源参数，不打开串口。"""

from unittest.mock import patch

from paper_live_bench import TimedLink
from robot_link.transport import SerialLink


def test_timed_link_preserves_transaction_metadata():
    link = object.__new__(TimedLink)
    link.timings = {}
    with patch.object(SerialLink, "record") as record:
        link.record("tx", "T:7 #STATUS", source="poll", transaction_id=7)
    record.assert_called_once_with("tx", "T:7 #STATUS", source="poll", transaction_id=7)
    assert link.timings[7]["sent_ns"] > 0
