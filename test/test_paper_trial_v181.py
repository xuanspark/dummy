"""检查未采集手爪时的完整录入、回放、取消和收尾命令；不连接设备。"""

import math
import unittest
from unittest.mock import patch

from paper_trial import HOME, REST
from paper_trial_v181 import TrialApp181
import test_paper_trial as legacy_tests


class OptionalHandTests(unittest.TestCase):
    def app(self, mode="GUI"):
        app = legacy_tests.TrialTests().app()
        app.__class__ = TrialApp181
        app.trial["mode"] = mode
        app.capture_hand = legacy_tests.Value(False)
        app.manual_cleanup_authorized = False
        app.entries[6].set("")
        app.events = []
        app.log = lambda event, **values: app.events.append(dict(event=event, **values))
        app.released.set(True)
        app.read = lambda: REST[:] + [-50] if app.sent and app.sent[-1].startswith("&0,-75,180") else HOME[:] + [-50]
        app.read_status = lambda: ["Status OK STATE:NORMAL CLOSED:0 OPENED:-194.38",
                                   "ENABLED:1 HOMED:1 ACTIVE:0 QUEUE:0", "FAULT:none"]
        return app

    def test_blank_gui_target_is_null_without_motion(self):
        app = self.app()
        app.record()
        self.assertIsNone(app.trial["points"][0][6])
        self.assertIsNone(app.events[-1]["hand_raw_deg"])
        self.assertEqual(app.sent, [])

    def test_zero_is_explicit_gui_target(self):
        app = self.app()
        app.entries[6].set("0")
        app.record()
        self.assertEqual(app.trial["points"][0][6], 0)

    def test_teach_does_not_capture_hand_unless_selected(self):
        app = self.app("TEACH")
        app.record()
        app.capture_hand.set(True)
        app.record()
        self.assertIsNone(app.trial["points"][0][6])
        self.assertEqual(app.trial["points"][1][6], -50)
        self.assertEqual(app.sent, [])

    def test_uncaptured_moving_hand_does_not_block_stable_arm_capture(self):
        app = self.app("TEACH")
        samples = iter([HOME[:] + [value] for value in range(5)])
        app.read = lambda: next(samples)
        app.record()
        self.assertIsNone(app.trial["points"][0][6])

    def test_captured_moving_hand_rejects_point(self):
        app = self.app("TEACH")
        app.capture_hand.set(True)
        samples = iter([HOME[:] + [value] for value in range(5)])
        app.read = lambda: next(samples)
        with self.assertRaisesRegex(ValueError, "移动"):
            app.record()
        self.assertEqual(app.trial["points"], [])

    def test_missing_hand_does_not_require_calibration(self):
        self.assertEqual(TrialApp181.validate_point(HOME[:] + [None], []), HOME[:] + [None])

    def test_invalid_hand_is_not_treated_as_missing(self):
        for value in ("bad", "nan", "inf", "1"):
            with self.subTest(value=value):
                app = self.app()
                app.entries[6].set(value)
                with self.assertRaises(ValueError):
                    app.record()
                self.assertEqual(app.sent, [])
                self.assertEqual(app.trial["points"], [])

    def test_gui_without_hand_sends_only_six_axis_moves(self):
        app = self.app()
        app.trial["points"] = [HOME[:] + [None]] * 3
        app.execute()
        self.assertEqual(app.sent, ["&0,0,90,0,0,0,5"] * 6)
        feedback = [event for event in app.events if event["event"] == "execute_point"]
        self.assertEqual(len(feedback), 6)
        for event in feedback:
            self.assertEqual(event["hand_action"], "skipped_not_collected")
            self.assertIsNone(event["hand_error_deg"])
            self.assertIsNone(event["hand_target"])
            self.assertEqual(event["hand_actual"], -50)

    def test_mixed_targets_defer_reference_and_skip_missing_points(self):
        app = self.app()
        app.trial["points"] = [HOME[:] + [None], HOME[:] + [0], HOME[:] + [None]]
        app.read = lambda: HOME[:] + [0]
        app.execute()
        self.assertEqual(app.sent[:4], ["&0,0,90,0,0,0,5", "&0,0,90,0,0,0,5", "!HD_O", "!HD_POS 0"])
        self.assertEqual(app.sent.count("!HD_O"), 1)
        self.assertEqual(app.sent.count("!HD_POS 0"), 2)

    def test_teach_without_hand_rests_without_automatic_close(self):
        app = self.app("TEACH")
        app.trial["points"] = [HOME[:] + [None]] * 3
        app.execute()
        self.assertEqual(app.sent[0], "!TEACH_OFF")
        self.assertEqual(app.sent[-1], "&0,-75,180,0,0,0,5")
        self.assertEqual(len(app.sent), 8)
        self.assertEqual(app.trial["cleanup_state"], "rest_holding")
        self.assertIn("保持使能", app.message.get())
        self.assertEqual(app.trial["state"], "succeeded")

    def test_cancel_empty_teach_does_not_close_hand(self):
        app = self.app("TEACH")
        app.cancel()
        self.assertEqual(app.sent, ["!TEACH_OFF", "&0,-75,180,0,0,0,5"])
        self.assertEqual(app.trial["state"], "cancelled")
        self.assertEqual(app.trial["cleanup_state"], "rest_holding")

    def test_mixed_teach_cleanup_does_not_close(self):
        app = self.app("TEACH")
        app.trial["points"] = [HOME[:] + [0], HOME[:] + [None]]
        app.finish_teach()
        self.assertNotIn("!CLOSE", app.sent)
        self.assertEqual(app.trial["cleanup_state"], "rest_holding")

    def test_failed_rest_does_not_claim_cleanup_success(self):
        app = self.app("TEACH")
        app.read = lambda: HOME[:] + [0]
        with self.assertRaises(ValueError):
            app.finish_teach()
        self.assertEqual(app.trial["cleanup_state"], "failed")
        self.assertNotIn("!CLOSE", app.sent)

    def test_invalid_saved_point_stops_before_any_motion(self):
        app = self.app()
        app.trial["points"] = [HOME[:] + [None], HOME[:] + [math.nan], HOME[:] + [0]]
        with self.assertRaises(ValueError):
            app.execute()
        self.assertEqual(app.sent, [])

    def test_automatic_close_is_guarded_even_for_empty_trial(self):
        app = self.app("TEACH")
        with self.assertRaisesRegex(ValueError, "不能自动闭合"):
            TrialApp181.send(app, "!CLOSE")

    def test_manual_cleanup_declined_does_not_move(self):
        app = self.app()
        app.trial["state"] = "succeeded"
        with patch("paper_trial_v181.messagebox.askyesno", return_value=False):
            app.manual_cleanup()
        self.assertEqual(app.sent, [])
        self.assertFalse(app.manual_cleanup_authorized)

    def test_manual_cleanup_requires_confirmation_and_checks_disabled(self):
        app = self.app()
        app.trial["state"] = "succeeded"
        app.read = lambda: REST[:] + [0]
        app.read_status = lambda: ["STATE:NORMAL", "ENABLED:0 HOMED:0 ACTIVE:0 QUEUE:0", "FAULT:none"]
        with patch("paper_trial_v181.messagebox.askyesno", return_value=True):
            app.manual_cleanup()
        self.assertEqual(app.sent, ["!CLOSE"])
        self.assertFalse(app.manual_cleanup_authorized)
        self.assertEqual(app.events[-1]["event"], "manual_cleanup_verified")


if __name__ == "__main__":
    unittest.main()
