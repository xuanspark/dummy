"""核验诊断接入不改变命令序列，且异常、过期采样和会话关联均可追溯。"""

import io
import json
from pathlib import Path
import tempfile
import threading
import unittest
from unittest.mock import patch

from j7_capture import J7Capture
import paper_trial_v162 as legacy
import paper_trial_v171 as console
from test_j7_mode_comparison import sample_line
from test_paper_trial_v162 import Clock, Root, Session, Variable


class CounterSession(Session):
    @property
    def counter(self):
        return len(self.commands)


class CaptureTests(unittest.TestCase):
    def test_all_samples_deduplicated_and_context_preserved(self):
        with tempfile.TemporaryDirectory() as directory:
            folder = Path(directory)
            source = folder / "watch.log"
            first = sample_line()
            second = first.replace("T 123 ", "T 124 ")
            source.write_text(first + second, encoding="utf-8")
            capture = J7Capture(source, folder, lambda: dict(trial_id=1234, active_command="!HD_C"))
            try:
                capture.consume()
                assert capture.last_advanced is not None
                capture.consume()
                self.assertEqual(capture.count, 2)
                rows = [json.loads(line) for line in (folder / "j7_samples.jsonl").read_text(encoding="utf-8").splitlines()]
                self.assertEqual([row["stlink"]["sample_ms"] for row in rows], [123, 124])
                self.assertTrue(all(row["trial_id"] == 1234 for row in rows))
                self.assertEqual(rows[0]["active_command"], "!HD_C")
            finally:
                capture.close()

    def test_latched_utf16_sample_is_retained_for_diagnosis(self):
        with tempfile.TemporaryDirectory() as directory:
            folder = Path(directory)
            source = folder / "watch.log"
            source.write_text(sample_line().replace("WD 0x101", "WD 0x10101"), encoding="utf-16")
            capture = J7Capture(source, folder)
            try:
                capture.consume()
                snapshot = capture.snapshot()
                assert snapshot["stlink"] is not None
                self.assertEqual(snapshot["stlink"]["latch"], 1)
                self.assertEqual(snapshot["stlink"]["errors"], 18)
                assert capture.last_advanced is not None
                capture.last_advanced -= 10
                stale = capture.snapshot()["stlink_error"]
                assert stale is not None
                self.assertIn("超过5秒", stale)
            finally:
                capture.close()

    def test_reader_closes_without_touching_source(self):
        with tempfile.TemporaryDirectory() as directory:
            folder = Path(directory)
            source = folder / "watch.log"
            source.write_text(sample_line(), encoding="utf-8")
            capture = J7Capture(source, folder)
            capture.start()
            capture.close()
            assert capture.thread is not None
            self.assertFalse(capture.thread.is_alive())
            self.assertTrue(capture.output.closed)
            self.assertEqual(source.read_text(encoding="utf-8"), sample_line())


class DiagnosticActionTests(unittest.TestCase):
    def make_app(self, kind, clock, **options):
        # 以无窗口、无串口的动态替身比较两个工具版本的日志和命令。
        from typing import Any
        app: Any = kind.__new__(kind)
        app.session = CounterSession(clock, **options)
        app.lock = threading.RLock()
        app.root = Root()
        app.message = Variable()
        app.position = Variable()
        app.trial = {"id": 123, "mode": "TEACH", "state": "executing"}
        app.active_command = None
        app.events = []
        app.log = lambda event, **values: app.events.append((event, values))
        return app

    def run_action(self, app, clock):
        with patch.object(legacy.time, "monotonic", clock.monotonic), \
                patch.object(legacy.time, "sleep", clock.sleep):
            return app.send("&0,0,90,0,0,0,5")

    def test_success_command_sequence_unchanged(self):
        commands = []
        for kind in (legacy.TrialApp162, console.TrialApp171):
            clock = Clock()
            app = self.make_app(kind, clock, duration=1)
            self.assertEqual(self.run_action(app, clock), "Move OK STATE:NORMAL")
            commands.append(app.session.commands)
        self.assertEqual(commands[0], commands[1])
        event = next(values for name, values in app.events if name == "diagnostic_command_start")
        self.assertEqual(event["request"], 1)
        self.assertIsNone(app.active_command)

    def test_fault_command_sequence_unchanged_and_error_archived(self):
        commands = []
        for kind in (legacy.TrialApp162, console.TrialApp171):
            clock = Clock()
            app = self.make_app(kind, clock, duration=35, fault_at=0.6)
            with self.assertRaisesRegex(RuntimeError, "节点7"):
                self.run_action(app, clock)
            commands.append(app.session.commands)
        self.assertEqual(commands[0], commands[1])
        self.assertTrue(any(name == "diagnostic_command_error" for name, _ in app.events))
        self.assertFalse(any(cmd in {"!RESUME", "!START", "!CLOSE"} for cmd in commands[1]))

    def test_event_contains_trial_and_diagnostic_with_new_version(self):
        app = self.make_app(console.TrialApp171, Clock())
        app.output = io.StringIO()
        app.event_lock = threading.RLock()
        class Capture:
            def snapshot(self):
                return dict(stlink=dict(running_mode=3, output_current_ma=700), stlink_age_s=0.1)
        app.capture = Capture()
        console.TrialApp171.log(app, "execute_point", tool_version="1.6.2")
        row = json.loads(app.output.getvalue())
        self.assertEqual(row["tool_version"], "1.7.1")
        self.assertEqual(row["trial_id"], 123)
        self.assertEqual(row["j7_diagnostic"]["stlink"]["output_current_ma"], 700)
        self.assertEqual(legacy.VERSION, "1.6.2")


if __name__ == "__main__":
    unittest.main()
