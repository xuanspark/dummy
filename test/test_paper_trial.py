"""现场实验工具的运动边界检查；使用替身，不打开串口。"""

import time
import unittest
from unittest.mock import patch
from typing import Any

from paper_trial import TrialApp, HOME, REST


class Value:
    def __init__(self, value):
        self.value = value

    def get(self):
        return self.value

    def set(self, value):
        self.value = value


class Root:
    def after(self, delay, method, *args):
        method(*args)


class TrialTests(unittest.TestCase):
    def app(self):
        # 无窗口测试会替换控件、串口方法及版本类，替身按动态对象使用。
        app: Any = TrialApp.__new__(TrialApp)
        app.root = Root()
        app.running = False
        app.message = Value("")
        app.entries = [Value(str(value)) for value in HOME] + [Value("0")]
        app.released = Value(False)
        app.point_target = Value(3)
        app.trial = dict(id=1, mode="GUI", points=[], state="recording", errors=0,
                         button_steps=1, started_monotonic=time.perf_counter(),
                         point_count=3, loops=2)
        app.worker = lambda action: action()
        app.log = lambda *args, **kwargs: None
        app.sent = []
        app.send = lambda command, **kwargs: app.sent.append(command)
        app.read = lambda: HOME[:] + [0.0]
        app.read_status = lambda: [
            "Status OK STATE:NORMAL HAND_CAL:1 CLOSED=0.00 OPENED=-194.38",
            "ENABLED:1 HOMED:1 ACTIVE:0 QUEUE:0",
        ]
        app.refresh_progress = lambda: ({mode: {"executed": 0, "reviewed": 0} for mode in ("GUI", "TEACH")}, [])
        return app

    def test_invalid_point_is_rejected_without_motion(self):
        app = self.app()
        app.entries[0].set("not-a-number")
        with self.assertRaises(ValueError):
            app.record()
        self.assertEqual(app.sent, [])
        self.assertEqual(app.trial["points"], [])

    def test_joint_limit_is_rejected_before_save(self):
        app = self.app()
        app.entries[1].set("98")
        with self.assertRaisesRegex(ValueError, "J2超出范围"):
            app.record()
        self.assertEqual(app.sent, [])
        self.assertEqual(app.trial["points"], [])

    def test_hand_limit_is_rejected_before_save(self):
        app = self.app()
        app.entries[6].set("1")
        with self.assertRaisesRegex(ValueError, "手爪原始角度超出范围"):
            app.record()
        self.assertEqual(app.sent, [])
        self.assertEqual(app.trial["points"], [])

    def test_playback_requires_operator_release(self):
        app = self.app()
        app.trial["points"] = [HOME[:] + [0.0]]*3
        with patch("paper_trial.messagebox.showinfo"):
            app.execute()
        self.assertEqual(app.sent, [])

    def test_feedback_failure_stops_subsequent_points(self):
        app = self.app()
        app.released.set(True)
        app.trial["points"] = [[2, 0, 90, 0, 0, 0, 0], [4, 0, 90, 0, 0, 0, 0], HOME[:] + [0.0]]
        with self.assertRaises(ValueError):
            app.execute()
        self.assertEqual(len([command for command in app.sent if command.startswith("&")]), 1)
        self.assertEqual(app.trial["state"], "failed")

    def test_cancel_gui_preserves_points_without_motion(self):
        app = self.app()
        app.trial["points"] = [HOME[:] + [0.0]]
        events = []
        app.log = lambda event, **values: events.append(event)
        app.cancel()
        self.assertEqual(app.sent, [])
        self.assertEqual(app.trial["state"], "cancelled")
        self.assertEqual(app.trial["points"], [HOME[:] + [0.0]])
        self.assertEqual(events, ["cancelled"])

    def test_cancel_teach_requires_release(self):
        app = self.app()
        app.trial["mode"] = "TEACH"
        with patch("paper_trial.messagebox.showinfo"):
            app.cancel()
        self.assertEqual(app.sent, [])
        self.assertEqual(app.trial["state"], "recording")

    def test_cancel_cannot_interrupt_execution(self):
        app = self.app()
        app.trial["state"] = "executing"
        app.cancel()
        self.assertEqual(app.trial["state"], "executing")
        self.assertEqual(app.sent, [])

    def test_record_valid_gui_point_does_not_move(self):
        app = self.app()
        app.entries[0].set("2")
        app.record()
        self.assertEqual(app.trial["points"], [[2.0, 0.0, 90.0, 0.0, 0.0, 0.0, 0.0]])
        self.assertEqual(app.sent, [])

    def test_hand_angle_is_converted_to_calibrated_percent(self):
        status = ["Status OK HAND_CAL:1 CLOSED=0.00 OPENED=-194.38"]
        self.assertEqual(TrialApp.hand_percent(-97.19, status), 50)
        self.assertAlmostEqual(TrialApp.hand_tolerance(status), 2.0438, places=4)

    def test_custom_point_count_is_enforced(self):
        app = self.app()
        app.trial["point_count"] = 2
        app.trial["points"] = [HOME[:] + [0.0]]
        app.released.set(True)
        with patch("paper_trial.messagebox.showinfo"):
            app.execute()
        self.assertEqual(app.sent, [])

    def test_formal_teach_accepts_actual_dragged_target(self):
        app = self.app()
        app.trial["mode"] = "TEACH"
        app.trial["practice"] = False
        app.read = lambda: [5, 0, 90, 0, 0, 0, -10]
        app.record()
        self.assertEqual(app.trial["points"], [[5, 0, 90, 0, 0, 0, -10]])

    def test_formal_teach_records_dragged_target(self):
        app = self.app()
        app.trial["mode"] = "TEACH"
        app.trial["practice"] = False
        app.read = lambda: [2, 0, 90, 0, 0, 0, -20]
        app.record()
        self.assertEqual(app.trial["points"], [[2, 0, 90, 0, 0, 0, -20]])

    def test_record_before_start_explains_without_motion(self):
        app = self.app()
        app.trial = None
        with patch("paper_trial.messagebox.showinfo") as dialog:
            app.record()
        dialog.assert_called_once()
        self.assertIn("本次没有保存", app.message.get())
        self.assertEqual(app.sent, [])

    def test_execute_before_start_explains_without_motion(self):
        app = self.app()
        app.trial = None
        with patch("paper_trial.messagebox.showinfo") as dialog:
            app.execute()
        dialog.assert_called_once()
        self.assertIn("当前已保存 0/3 点", app.message.get())
        self.assertEqual(app.sent, [])

    def teach_playback(self):
        app = self.app()
        app.trial["mode"] = "TEACH"
        app.trial["points"] = [HOME[:] + [0.0]] * 3
        app.released.set(True)
        app.read = lambda: REST[:] + [0.0] if "!CLOSE" in app.sent else HOME[:] + [0.0]
        app.read_status = lambda: [
            "Status OK STATE:NORMAL HAND_CAL:1 CLOSED=0.00 OPENED=-194.38",
            "ENABLED:0 HOMED:0 ACTIVE:0 QUEUE:0",
            "FAULT:none",
        ]
        return app

    def test_teach_closes_after_six_moves_and_verifies_rest(self):
        app = self.teach_playback()
        app.execute()
        self.assertEqual(app.sent[0], "!TEACH_OFF")
        self.assertEqual(app.sent.count("!HD_O"), 1)
        self.assertEqual(len([command for command in app.sent if command.startswith("&")]), 6)
        self.assertEqual(app.sent[-1], "!CLOSE")
        self.assertEqual(app.trial["state"], "succeeded")
        self.assertEqual(app.trial["cleanup_state"], "succeeded")
        self.assertGreaterEqual(app.trial["session_total_s"], app.trial["total_s"] + app.trial["cleanup_s"])

    def test_close_error_keeps_playback_evidence_and_fails_group(self):
        app = self.teach_playback()
        def send(command, **kwargs):
            app.sent.append(command)
            if command == "!CLOSE":
                raise RuntimeError("Close Error: task_failed")
        app.send = send
        with self.assertRaises(RuntimeError):
            app.execute()
        self.assertEqual(app.trial["state"], "failed")
        self.assertEqual(app.trial["playback_state"], "succeeded")
        self.assertEqual(app.trial["cleanup_state"], "failed")
        self.assertEqual(app.sent.count("!CLOSE"), 1)

    def test_enabled_or_wrong_rest_feedback_rejects_cleanup(self):
        for invalid in ("enabled", "pose", "nan", "fault"):
            with self.subTest(invalid=invalid):
                app = self.teach_playback()
                if invalid == "enabled":
                    app.read_status = lambda: ["STATE:NORMAL", "ENABLED:1 HOMED:0 ACTIVE:0 QUEUE:0", "FAULT:none"]
                elif invalid == "fault":
                    app.read_status = lambda: ["STATE:NORMAL", "ENABLED:0 HOMED:0 ACTIVE:0 QUEUE:0", "FAULT:hand_contact_not_reported"]
                else:
                    app.read = lambda: ([float("nan")]*7 if invalid == "nan" else HOME[:] + [0.0]) if "!CLOSE" in app.sent else HOME[:] + [0.0]
                with self.assertRaises(ValueError):
                    app.execute()
                self.assertEqual(app.trial["state"], "failed")

    def test_motion_failure_does_not_trigger_shutdown(self):
        app = self.teach_playback()
        app.read = lambda: REST[:] + [0.0]
        with self.assertRaises(ValueError):
            app.execute()
        self.assertNotIn("!CLOSE", app.sent)

    def test_gui_success_does_not_shutdown(self):
        app = self.app()
        app.trial["points"] = [HOME[:] + [0.0]]*3
        app.released.set(True)
        app.execute()
        self.assertEqual(len([command for command in app.sent if command.startswith("&")]), 6)
        self.assertEqual(len([command for command in app.sent if command.startswith("!HD_POS")]), 6)
        self.assertEqual(app.sent.count("!HD_O"), 1)
        self.assertNotIn("!CLOSE", app.sent)

    def test_cancel_teach_closes_and_preserves_points(self):
        app = self.teach_playback()
        app.cancel()
        self.assertEqual(app.sent, ["!TEACH_OFF", "!CLOSE"])
        self.assertEqual(app.trial["state"], "cancelled")
        self.assertEqual(len(app.trial["points"]), 3)

    def test_prepare_requires_new_release_confirmation(self):
        app = self.app()
        app.trial = None
        with patch("paper_trial.messagebox.askyesno", return_value=False):
            app.prepare()
        self.assertEqual(app.sent, [])

    def test_prepare_does_not_home_after_start_failure(self):
        app = self.app()
        app.trial = None
        app.ready = Value(True)
        app.read_status = lambda: ["STATE:NORMAL", "ENABLED:0 HOMED:0 ACTIVE:0 QUEUE:0", "FAULT:none"]
        def send(command, **kwargs):
            app.sent.append(command)
            raise RuntimeError("Started Error: task_failed")
        app.send = send
        with patch("paper_trial.messagebox.askyesno", return_value=True):
            with self.assertRaises(RuntimeError):
                app.prepare()
        self.assertEqual(app.sent, ["!START"])

    def test_prepare_disabled_robot_returns_home_without_starting_trial(self):
        app = self.app()
        app.trial = None
        app.ready = Value(True)
        app.read_status = lambda: ["STATE:NORMAL", "FAULT:none", "ENABLED:1 HOMED:1 ACTIVE:0 QUEUE:0" if "!HOME" in app.sent else "ENABLED:0 HOMED:0 ACTIVE:0 QUEUE:0"]
        with patch("paper_trial.messagebox.askyesno", return_value=True):
            app.prepare()
        self.assertEqual(app.sent, ["!START", "!HOME"])
        self.assertIsNone(app.trial)
        self.assertFalse(app.ready.get())


if __name__ == "__main__":
    unittest.main()
