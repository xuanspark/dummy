"""现场实验工具的运动边界检查；使用替身，不打开串口。"""

import time
import unittest
from unittest.mock import patch

from paper_trial import TrialApp, HOME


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
        app = TrialApp.__new__(TrialApp)
        app.root = Root()
        app.running = False
        app.message = Value("")
        app.entries = [Value(str(value)) for value in HOME]
        app.released = Value(False)
        app.trial = dict(id=1, mode="GUI", points=[], state="recording", errors=0,
                         button_steps=1, started_monotonic=time.perf_counter())
        app.worker = lambda action: action()
        app.log = lambda *args, **kwargs: None
        app.sent = []
        app.send = lambda command: app.sent.append(command)
        app.read = lambda: HOME[:]
        app.refresh_progress = lambda: ({mode: {"executed": 0, "reviewed": 0} for mode in ("GUI", "TEACH")}, [])
        return app

    def test_outside_target_is_rejected_without_motion(self):
        app = self.app()
        app.entries[0].set("80")
        with self.assertRaises(ValueError):
            app.record()
        self.assertEqual(app.sent, [])
        self.assertEqual(app.trial["points"], [])

    def test_playback_requires_operator_release(self):
        app = self.app()
        app.trial["points"] = [HOME[:]]*3
        with patch("paper_trial.messagebox.showinfo"):
            app.execute()
        self.assertEqual(app.sent, [])

    def test_feedback_failure_stops_subsequent_points(self):
        app = self.app()
        app.released.set(True)
        app.trial["points"] = [[2, 0, 90, 0, 0, 0], [4, 0, 90, 0, 0, 0], HOME[:]]
        with self.assertRaises(ValueError):
            app.execute()
        self.assertEqual(len(app.sent), 1)
        self.assertEqual(app.trial["state"], "failed")

    def test_cancel_gui_preserves_points_without_motion(self):
        app = self.app()
        app.trial["points"] = [HOME[:]]
        events = []
        app.log = lambda event, **values: events.append(event)
        app.cancel()
        self.assertEqual(app.sent, [])
        self.assertEqual(app.trial["state"], "cancelled")
        self.assertEqual(app.trial["points"], [HOME])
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
        self.assertEqual(app.trial["points"], [[2, 0, 90, 0, 0, 0]])
        self.assertEqual(app.sent, [])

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


if __name__ == "__main__":
    unittest.main()
