"""使用虚拟时钟及串口替身核验等待逻辑，不连接真实设备。"""

import io
import json
import threading
import unittest
from unittest.mock import patch

import paper_trial
import paper_trial_v162 as console


class Clock:
    def __init__(self):
        self.now = 0.0

    def monotonic(self):
        return self.now

    def sleep(self, seconds):
        self.now += seconds


class Variable:
    def __init__(self):
        self.values = []

    def set(self, value):
        self.values.append(value)


class Root:
    def after(self, delay, callback, *args):
        callback(*args)


class Session:
    def __init__(self, clock, duration=35, fault_at=None, missing_status=False):
        self.clock = clock
        self.duration = duration
        self.fault_at = fault_at
        self.missing_status = missing_status
        self.items = {}
        self.commands = []
        self.completed = []
        self.records = []

    def send(self, command):
        request = len(self.commands) + 1
        self.commands.append(command)
        if command == "#STATUS":
            fault = self.fault_at is not None and self.clock.now >= self.fault_at
            lines = [f"Status OK STATE:{'EMERGENCY_STOP' if fault else 'NORMAL'}",
                     f"FAULT:{'node_safety_latched' if fault else 'none'} NODE:{7 if fault else 0}",
                     "HD[7] OL angle=-0.5 finished=1 stalled=0"]
            if self.missing_status:
                lines = []
        else:
            lines = []
        self.items[request] = {"command": command, "lines": lines}
        return request

    def terminal(self, request):
        command = self.items[request]["command"]
        if command == "#STATUS":
            return "Status End"
        if command == "#GETJPOS":
            return "GetJPos OK 0 0 90 0 0 0 H:1"
        return "Move OK STATE:NORMAL" if self.clock.now >= self.duration else None

    def wait(self, request, timeout):
        self.completed.append(request)
        return self.terminal(request)

    def record(self, direction, value):
        self.records.append((direction, value))


class ActionWaitTests(unittest.TestCase):
    def make_app(self, **options):
        clock = Clock()
        # 替身使用动态控件与会话，避免启动图形界面或打开串口。
        from typing import Any
        app: Any = console.TrialApp162.__new__(console.TrialApp162)
        app.session = Session(clock, **options)
        app.lock = threading.RLock()
        app.root = Root()
        app.message = Variable()
        app.position = Variable()
        app.events = []
        app.log = lambda event, **values: app.events.append((event, values))
        return app, clock

    def run_action(self, app, clock, command="&0,0,90,0,0,0,5", **kwargs):
        with patch.object(console.time, "monotonic", clock.monotonic), \
                patch.object(console.time, "sleep", clock.sleep):
            return app.send(command, **kwargs)

    def test_long_move_completes_after_old_thirty_second_limit(self):
        app, clock = self.make_app(duration=35)
        self.assertEqual(self.run_action(app, clock), "Move OK STATE:NORMAL")
        self.assertGreaterEqual(clock.now, 35)
        self.assertEqual(app.session.commands.count("&0,0,90,0,0,0,5"), 1)
        self.assertGreater(app.session.commands.count("#STATUS"), 30)
        self.assertTrue(app.position.values)
        self.assertFalse(any(event == "action_timeout" for event, _ in app.events))

    def test_device_fault_ends_wait_promptly_without_recovery_commands(self):
        app, clock = self.make_app(duration=35, fault_at=0.6)
        with self.assertRaisesRegex(RuntimeError, "节点7"):
            self.run_action(app, clock)
        self.assertLess(clock.now, 2)
        self.assertTrue(any(event == "action_fault" for event, _ in app.events))
        self.assertFalse(any(command in {"!RESUME", "!START", "!CLOSE"}
                             for command in app.session.commands))

    def test_motion_timeout_does_not_retry(self):
        app, clock = self.make_app(duration=1000)
        with self.assertRaisesRegex(TimeoutError, "90秒"):
            self.run_action(app, clock)
        self.assertGreaterEqual(clock.now, 90)
        self.assertEqual(sum(command.startswith("&") for command in app.session.commands), 1)
        self.assertTrue(any(event == "action_timeout" for event, _ in app.events))

    def test_hand_keeps_thirty_second_limit(self):
        app, clock = self.make_app(duration=1000)
        with self.assertRaisesRegex(TimeoutError, "30秒"):
            self.run_action(app, clock, "!HD_POS 50")
        self.assertLess(clock.now, 31)

    def test_incomplete_status_stops_without_position_or_next_action(self):
        app, clock = self.make_app(missing_status=True)
        with self.assertRaisesRegex(RuntimeError, "不完整"):
            self.run_action(app, clock)
        self.assertEqual(app.session.commands, ["&0,0,90,0,0,0,5", "#STATUS"])

    def test_legacy_version_and_snapshot_contract_remain_unchanged(self):
        self.assertEqual(paper_trial.VERSION, "1.6.2")
        self.assertEqual(console.VERSION, "1.6.2")

    def test_failure_before_start_event_keeps_new_tool_version(self):
        app, _ = self.make_app()
        app.output = io.StringIO()
        trial = {"state": "failed", "tool_version": "1.6.1"}
        console.TrialApp162.log(app, "error", trial=trial, error="准备未完成")
        record = json.loads(app.output.getvalue())
        self.assertEqual(record["trial"]["tool_version"], "1.6.2")
        self.assertEqual(record["tool_version"], "1.6.2")


if __name__ == "__main__":
    unittest.main()
