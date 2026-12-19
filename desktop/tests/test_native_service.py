"""原生启动器生命周期边界；退出拒绝时不得强杀侧车。"""

from pathlib import Path
import subprocess
from types import SimpleNamespace
import unittest
from unittest.mock import MagicMock, patch

from desktop.service import DesktopConfig, ROOT
from desktop.webview2_dev import BackendService, request_shutdown, source_signature, wait_ready


class NativeLifecycleTests(unittest.TestCase):
    def test_reload_watches_only_the_current_backend_and_desktop_sources(self):
        for edition, model in (("local", "robot_core/models.py"),
                               ("ros2", "ros2_ws/src/robot_core/robot_core/models.py")):
            with self.subTest(edition=edition):
                backend = DesktopConfig(edition).backend_path
                watched = {Path(row[0]) for row in source_signature(edition)}
                self.assertIn(backend / model, watched)
                self.assertIn(backend / "app/config.py", watched)
                self.assertIn(backend / "robot_link/device.py", watched)
                self.assertIn(ROOT / "desktop/sidecar.py", watched)
                for path in watched:
                    self.assertTrue(backend in path.parents or path.parent == ROOT / "desktop", path)
                    self.assertFalse({"artifacts", "tests", "__pycache__"}.intersection(path.parts))

    def backend(self):
        args = SimpleNamespace(data_dir=Path("desktop/artifacts/unit-native"), edition="local", backend_port=0, frontend_port=None)
        backend = BackendService(args, Path("desktop/artifacts/unit-native"), MagicMock())
        backend.session = {"url": "http://127.0.0.1:1", "token": "unit-session"}
        backend.process = MagicMock()
        backend.process.poll.return_value = None
        return backend

    @patch("desktop.webview2_dev.request_shutdown", return_value=False)
    def test_refused_shutdown_retains_process(self, shutdown):
        backend = self.backend()
        self.assertFalse(backend.stop())
        backend.process.wait.assert_not_called()
        backend.process.terminate.assert_not_called()
        backend.process.kill.assert_not_called()

    @patch("desktop.webview2_dev.request_shutdown", return_value=True)
    def test_shutdown_timeout_retains_process(self, shutdown):
        backend = self.backend()
        backend.process.wait.side_effect = subprocess.TimeoutExpired("sidecar", 15)
        self.assertFalse(backend.stop())
        backend.process.terminate.assert_not_called()
        backend.process.kill.assert_not_called()

    @patch("desktop.webview2_dev.request_shutdown", return_value=True)
    def test_confirmed_shutdown_waits_for_owned_process(self, shutdown):
        backend = self.backend()
        self.assertTrue(backend.stop())
        shutdown.assert_called_once_with(backend.session)
        backend.process.wait.assert_called_once_with(timeout=15)

    @patch("desktop.webview2_dev.request_shutdown")
    def test_already_exited_process_requires_no_request(self, shutdown):
        backend = self.backend()
        backend.process.poll.return_value = 0
        self.assertTrue(backend.stop())
        shutdown.assert_not_called()

    def test_missing_session_never_reports_safe_shutdown(self):
        self.assertFalse(request_shutdown(None))

    @patch("desktop.webview2_dev.build_opener")
    def test_unreachable_backend_never_reports_safe_shutdown(self, opener):
        opener.return_value.open.side_effect = OSError("offline")
        self.assertFalse(request_shutdown({"url": "http://127.0.0.1:1", "token": "test"}))

    def test_failed_startup_is_reported_without_waiting(self):
        process = MagicMock()
        process.poll.return_value = 1
        process.returncode = 1
        with self.assertRaisesRegex(RuntimeError, "侧车启动失败"):
            wait_ready(Path("desktop/artifacts/missing-ready.json"), process)

    def test_ready_timeout_has_bounded_wait(self):
        process = MagicMock()
        process.poll.return_value = None
        with self.assertRaises(TimeoutError):
            wait_ready(Path("desktop/artifacts/missing-ready.json"), process, timeout=0)


if __name__ == "__main__":
    unittest.main()
