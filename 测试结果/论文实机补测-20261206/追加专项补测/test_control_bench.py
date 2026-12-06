"""离线验证状态严格区分；不连接串口、不发送设备指令。"""

import unittest

from control_bench import parse_status, require_state


def lines(state):
    return [f"Status OK STATE:{state} CAN_RX:1 CAN_DROP:0",
            "ENABLED:1 HOMED:1 ACTIVE:0 QUEUE:0", "Status End"]


class StateTests(unittest.TestCase):
    def test_emergency_stop_is_never_paused(self):
        observed = parse_status(lines("EMERGENCY_STOP"))
        self.assertEqual(observed["label"], "急停")
        with self.assertRaises(ValueError):
            require_state(observed, "PAUSED")

    def test_paused_is_never_emergency_stop(self):
        observed = parse_status(lines("PAUSED"))
        self.assertEqual(observed["label"], "暂停")
        with self.assertRaises(ValueError):
            require_state(observed, "EMERGENCY_STOP")

    def test_pause_pending_is_not_paused(self):
        with self.assertRaises(ValueError):
            require_state(parse_status(lines("PAUSE_PENDING")), "PAUSED")

    def test_state_prefix_is_not_accepted(self):
        for value in ("PAUSED_UNKNOWN", "NORMAL_UNKNOWN", "UNKNOWN"):
            with self.subTest(value=value), self.assertRaises(ValueError):
                parse_status(lines(value))

    def test_missing_or_multiple_headers_are_rejected(self):
        with self.assertRaises(ValueError):
            parse_status(lines("PAUSED")[1:])
        with self.assertRaises(ValueError):
            parse_status([*lines("PAUSED"), lines("EMERGENCY_STOP")[0]])

    def test_zero_fifo_does_not_determine_device_state(self):
        observed = parse_status(lines("EMERGENCY_STOP"))
        self.assertEqual(observed["queue"], 0)
        self.assertEqual(observed["state"], "EMERGENCY_STOP")
        require_state(observed, "EMERGENCY_STOP")


if __name__ == "__main__":
    unittest.main()
