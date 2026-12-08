"""专项脚本的离线保护、分组顺序及日志解析测试，不连接硬件。"""

import json
import os
from pathlib import Path
import tempfile
import time
import unittest
from unittest.mock import patch

from j7_mode_comparison import Comparison, DEFAULT_POINTS, HOME, Sampler, SamplingInput, build_parser, load_points, main, parse_samples, validate_status


def status(state="NORMAL", active=0):
    return [f"Status OK STATE:{state}", "FAULT:none NODE:0",
            f"ENABLED:1 HOMED:1 ACTIVE:{active} QUEUE:0"] + [
                f"J[{node}] OL" for node in range(1, 7)] + ["HD[7] OL"]


def sample_line():
    ctrl = [0] * 26
    ctrl[0], ctrl[2], ctrl[1] = 0x2000163c, 0x20001618, 0x303
    ctrl[5], ctrl[12], ctrl[15], ctrl[19] = 42, 700, 700, 700
    return ("T 123 TICK 0x1000 WD 0x101 0xfff ERR 0x0 0x12 0x8 0x0 0x0 0x0 "
            "ESR 0x0 ADC 0x123 0x234 CTRL " + " ".join(hex(v) for v in ctrl) + "\n")


class ComparisonTests(unittest.TestCase):
    def test_direct_invocation_defaults_to_execution(self):
        args = build_parser().parse_args([])
        self.assertFalse(args.preview)
        with tempfile.TemporaryDirectory() as folder:
            with patch("j7_mode_comparison.__file__", str(Path(folder) / "test" / "runner.py")), \
                    patch("j7_mode_comparison.SamplingInput") as monitor, \
                    patch("j7_mode_comparison.Sampler"), \
                    patch("j7_mode_comparison.Session") as session, \
                    patch("j7_mode_comparison.Comparison") as comparison:
                self.assertEqual(main([]), 0)
                session.assert_called_once()
                comparison.return_value.run.assert_called_once()
                monitor.return_value.close.assert_called_once()
                self.assertEqual(len(list((Path(folder) / "测试结果").iterdir())), 1)

    def test_preview_never_opens_serial_or_sampler(self):
        with patch("j7_mode_comparison.Session") as session, \
                patch("j7_mode_comparison.SamplingInput") as monitor:
            self.assertEqual(main(["--preview"]), 0)
            session.assert_not_called()
            monitor.assert_not_called()

    def test_reuses_active_sampling_without_second_openocd(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            results = root / "测试结果"
            results.mkdir()
            path = results / "j7-bus-watch.log"
            path.write_text(sample_line(), encoding="utf-8")
            monitor = SamplingInput(root, results)
            with patch("j7_mode_comparison.subprocess.Popen") as process:
                self.assertEqual(monitor.resolve(), path)
                monitor.close()
                process.assert_not_called()

    def test_explicit_log_is_respected(self):
        monitor = SamplingInput(Path("root"), Path("output"))
        self.assertEqual(monitor.resolve(Path("manual.log")), Path("manual.log"))

    def test_sampling_failure_prevents_any_serial_access(self):
        with tempfile.TemporaryDirectory() as folder:
            with patch("j7_mode_comparison.SamplingInput") as monitor, \
                    patch("j7_mode_comparison.Sampler") as sampler, \
                    patch("j7_mode_comparison.Session") as session:
                sampler.return_value.latest.side_effect = RuntimeError("J7安全锁存")
                self.assertEqual(main(["--folder", str(Path(folder) / "result")]), 1)
                session.assert_not_called()
                monitor.return_value.close.assert_called_once()

    def test_parse_motor_mode_and_current(self):
        row = parse_samples(sample_line())[0]
        self.assertEqual((row["running_mode"], row["request_mode"], row["output_current_ma"]), (3, 3, 700))
        self.assertEqual(row["errors"], 18)

    def test_wrapped_hex_and_partial_sample(self):
        line = sample_line().replace("0x20001618", "0x2000\n1618")
        self.assertEqual(len(parse_samples(line + "T 124 TICK 0x")), 1)

    def test_invalid_pointer_not_accepted(self):
        self.assertEqual(parse_samples(sample_line().replace("0x20001618", "0x20001610")), [])

    def test_utf16_log_supported_and_stopped_sampling_rejected(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "watch.log"
            path.write_text(sample_line(), encoding="utf-16")
            sampler = Sampler(path)
            self.assertEqual(sampler.latest()["output_current_ma"], 700)
            old = time.time() - 10
            os.utime(path, (old, old))
            with self.assertRaises(RuntimeError):
                sampler.latest()

    def test_swd_latch_stops_even_when_serial_has_no_fault(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "watch.log"
            path.write_text(sample_line().replace("WD 0x101", "WD 0x10101"), encoding="utf-8")
            with self.assertRaises(RuntimeError):
                Sampler(path).latest()

    def test_estop_and_pending_tasks_block_start(self):
        for lines in [status("EMERGENCY_STOP"), status(active=1), status()[:-1]]:
            with self.assertRaises(RuntimeError):
                validate_status(lines, idle=True)

    def test_offline_hand_blocks_motion(self):
        lines = status()
        lines[-1] = "HD[7] NL"
        with self.assertRaises(RuntimeError):
            validate_status(lines)

    def test_invalid_custom_points_rejected(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "points.json"
            for points in [[HOME, [999, 0, 90, 0, 0, 0], HOME], [HOME, [True, 0, 90, 0, 0, 0], HOME], [[1, 2]]]:
                path.write_text(json.dumps(points), encoding="utf-8")
                with self.assertRaises(ValueError):
                    load_points(path)

    def test_three_groups_have_identical_motions_and_gaps(self):
        class FakeSampler:
            def __init__(self):
                self.tick = 0
                self.path = Path("offline.log")

            def latest(self):
                self.tick += 1
                return {"sample_ms": self.tick}

        class Runner(Comparison):
            def __init__(self):
                self.commands, self.pauses = [], []
                self.sampler = FakeSampler()
                self.expected_mode = None

            def log(self, *args, **kwargs):
                pass

            def snapshot(self, **kwargs):
                lines = status()
                if self.group == "cleanup":
                    lines[2] = "ENABLED:0 HOMED:0 ACTIVE:0 QUEUE:0"
                return lines, {"errors": 0}

            def action(self, command, **kwargs):
                self.commands.append((self.group, command))

            def check_pose(self, target):
                pass

            def observe(self, seconds):
                self.pauses.append(seconds)

        runner = Runner()
        runner.group = "preflight"
        runner.run(DEFAULT_POINTS, 5, 30, 2)
        motions = [[cmd for group, cmd in runner.commands if group == key and cmd.startswith("&")]
                   for key in ("disabled", "current", "position")]
        self.assertEqual(motions[0], motions[1])
        self.assertEqual(motions[1], motions[2])
        self.assertEqual(len(motions[0]), 3)
        self.assertIn(("disabled", "!HD_DIS"), runner.commands)
        self.assertIn(("current", "!HD_C"), runner.commands)
        self.assertIn(("position", "!HD_POS 0"), runner.commands)
        self.assertEqual(runner.pauses, [2, 30, 2, 30, 2])

    def test_fault_during_action_does_not_send_next_motion(self):
        class FakeSession:
            def __init__(self):
                self.sent = []

            def send(self, command):
                self.sent.append(command)
                return 1

            def terminal(self, request):
                return None

        runner = Comparison.__new__(Comparison)
        runner.session, runner.timeout = FakeSession(), 90
        runner.log = lambda *a, **k: None
        calls = []

        def snapshot(**kwargs):
            calls.append(kwargs)
            if len(calls) > 1:
                raise RuntimeError("节点7安全锁存")

        with patch.object(runner, "snapshot", side_effect=snapshot), self.assertRaises(RuntimeError):
            runner.action("&0,0,90,0,0,0,5")
        self.assertEqual(runner.session.sent, ["&0,0,90,0,0,0,5"])

    def test_group_one_rejects_nonzero_disabled_current(self):
        class FakeSampler:
            def latest(self):
                return dict(running_mode=0, request_mode=0, output_current_ma=700)

        runner = Comparison.__new__(Comparison)
        runner.sampler, runner.expected_mode = FakeSampler(), 0
        runner.log = lambda *a, **k: None
        with patch.object(runner, "query", return_value=status()), self.assertRaises(RuntimeError):
            runner.snapshot()

    def test_abort_only_sends_stop_and_never_resume(self):
        runner = Comparison.__new__(Comparison)
        sent = []
        runner.log = lambda *a, **k: None
        runner.modified = True
        with patch.object(runner, "query", side_effect=sent.append):
            runner.abort(RuntimeError("安全锁存"))
        self.assertEqual(sent, ["!STOP"])


if __name__ == "__main__":
    unittest.main()
