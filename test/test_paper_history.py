"""验证正式组进度统计，均使用临时日志，不连接机械臂。"""

import json
from pathlib import Path
import tempfile
import unittest

from paper_history import load_progress


class HistoryTests(unittest.TestCase):
    def events(self, practice=False, reviewed=True):
        events = [{"event": "execute_point", "trial_id": 1, "loop": loop, "index": index,
                   "max_error_deg": 0} for loop in (1, 2) for index in range(3)]
        events.append({"event": "result", "trial": {"id": 1, "mode": "GUI", "practice": practice,
                       "state": "succeeded", "target_j1": [2, 4, 0], "point_policy": "fixed_j1_targets",
                       "started_at": "2026-11-25T02:00:00+08:00"}})
        if reviewed:
            events.append({"event": "review", "trial_id": 1, "review": "通过"})
        return events

    def read(self, events):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "trials.jsonl"
            path.write_text("\n".join(json.dumps(event) for event in events) + "\n", encoding="utf-8")
            return load_progress(Path(folder))

    def test_practice_is_excluded(self):
        counts, pending = self.read(self.events(practice=True))
        self.assertEqual(counts["GUI"], {"executed": 0, "reviewed": 0})
        self.assertEqual(pending, [])

    def test_unreviewed_result_can_be_restored(self):
        counts, pending = self.read(self.events(reviewed=False))
        self.assertEqual(counts["GUI"], {"executed": 1, "reviewed": 0})
        self.assertEqual(pending[0]["id"], 1)

    def test_duplicate_reviews_count_once(self):
        events = self.events()
        events.append(events[-1])
        counts, pending = self.read(events)
        self.assertEqual(counts["GUI"], {"executed": 1, "reviewed": 1})
        self.assertEqual(pending, [])

    def test_incomplete_motion_is_excluded(self):
        counts, pending = self.read(self.events()[1:])
        self.assertEqual(counts["GUI"]["executed"], 0)
        self.assertEqual(pending, [])

    def test_user_defined_point_count_and_loop_count(self):
        events = [
            {"event": "execute_point", "trial_id": 2, "loop": loop, "index": index,
             "max_error_deg": 0, "joints_max_error_deg": 0, "hand_error_deg": 0,
             "hand_tolerance_deg": 2}
            for loop in (1, 2, 3) for index in range(2)
        ]
        events.extend([
            {"event": "result", "trial": {"id": 2, "mode": "TEACH", "practice": False,
                       "state": "succeeded", "task_scheme": "TEACHER_DEFINED_POINTS_V2",
                       "point_policy": "teacher_defined_feedback", "point_count": 2,
                       "loops": 3, "started_at": "2026-11-25T02:00:00+08:00"}},
            {"event": "review", "trial_id": 2, "review": "通过"},
        ])
        counts, pending = self.read(events)
        self.assertEqual(counts["TEACH"], {"executed": 1, "reviewed": 1})
        self.assertEqual(pending, [])

    def test_explicitly_skipped_hand_is_accepted_without_zero_error(self):
        events = self.events()
        for event in events[:6]:
            event.update(target=[0, 0, 90, 0, 0, 0, None], hand_action="skipped_not_collected",
                         hand_target=None, hand_percent_target=None, hand_error_deg=None,
                         hand_tolerance_deg=None)
        counts, _ = self.read(events)
        self.assertEqual(counts["GUI"]["executed"], 1)

    def test_skipped_hand_with_real_target_is_rejected(self):
        events = self.events()
        events[0].update(target=[0, 0, 90, 0, 0, 0, 0], hand_action="skipped_not_collected")
        counts, _ = self.read(events)
        self.assertEqual(counts["GUI"]["executed"], 0)

    def test_executed_hand_cannot_have_missing_error(self):
        events = self.events()
        events[0].update(hand_action="executed", hand_target=0, hand_error_deg=None)
        counts, _ = self.read(events)
        self.assertEqual(counts["GUI"]["executed"], 0)


if __name__ == "__main__":
    unittest.main()
