"""不连接设备，核验服务识别、单实例与关闭边界。"""

import os
from pathlib import Path
import subprocess
import time
import unittest
from unittest.mock import MagicMock, patch

from desktop.service import DesktopConfig, FrontendService, InstanceLock, ROOT, ROS_SCRIPTS, backend_origin


def metadata(edition="local", backend="http://127.0.0.1:8136"):
    return {"application": "t3-workbench", "edition": edition,
            "mode": "development", "hmr": True, "backend": backend}


class DesktopServiceTests(unittest.TestCase):
    def service(self, config=None):
        return FrontendService(config or DesktopConfig(), ROOT / "desktop/artifacts/unit")

    def test_defaults_keep_editions_on_separate_ports(self):
        self.assertEqual(DesktopConfig().url, "http://127.0.0.1:5177")
        self.assertEqual(DesktopConfig("ros2").url, "http://127.0.0.1:5176")

    def test_python_editions_use_their_own_sources(self):
        for edition, folder in (("local", "普通版"), ("ros2", "ros版")):
            with self.subTest(edition=edition):
                config = DesktopConfig(edition)
                project = ROOT / "上位机开发" / "python" / folder
                self.assertEqual(config.frontend, project / "前端")
                self.assertEqual(config.backend_path, project / "后端")
                self.assertTrue((config.frontend / "vite.config.js").is_file())
                self.assertTrue((config.backend_path / "app/config.py").is_file())
        self.assertTrue((ROS_SCRIPTS / "background_guard.py").is_file())

    def test_invalid_edition_and_ports_are_rejected(self):
        for config in [("other", None), ("local", 80), ("ros2", 65536)]:
            with self.subTest(config=config), self.assertRaises(ValueError):
                DesktopConfig(config[0], config[1])

    def test_backend_accepts_http_https_ipv6_and_removes_trailing_slash(self):
        for origin in ["http://127.0.0.1:8136", "http://192.168.2.5:8018", "https://localhost:8443", "http://[::1]:8136"]:
            self.assertEqual(backend_origin(origin + "/"), origin)

    def test_backend_rejects_credentials_paths_queries_and_invalid_port(self):
        for origin in ["file:///app", "http://user:pass@localhost", "http://localhost/api", "http://localhost?x=1", "http://localhost#x", "http://localhost:99999", ""]:
            with self.subTest(origin=origin), self.assertRaises(ValueError):
                backend_origin(origin)

    def test_rejects_other_edition_and_missing_hot_update(self):
        for value in [metadata("ros2"), {**metadata(), "hmr": False}, {**metadata(), "application": "other"}, {**metadata(), "mode": "production"}, []]:
            with self.subTest(value=value), self.assertRaises(RuntimeError):
                self.service().validate(value)

    def test_reused_frontend_must_match_explicit_backend(self):
        service = self.service(DesktopConfig(backend="http://127.0.0.1:9000"))
        with self.assertRaises(RuntimeError):
            service.validate(metadata())
        self.assertEqual(service.validate(metadata(backend="http://127.0.0.1:9000"))["backend"], "http://127.0.0.1:9000")

    @patch("desktop.service.subprocess.Popen")
    @patch("desktop.service.read_json", return_value=metadata())
    @patch("desktop.service.socket.create_connection")
    def test_existing_service_is_reused_without_spawning(self, connect, read, popen):
        service = self.service()
        self.assertEqual(service.ensure(), metadata())
        self.assertTrue(service.reused)
        service.close()
        popen.assert_not_called()

    @patch("desktop.service.subprocess.Popen")
    @patch("desktop.service.read_json", return_value=metadata("ros2"))
    @patch("desktop.service.socket.create_connection")
    def test_foreign_port_is_not_killed_or_replaced(self, connect, read, popen):
        with self.assertRaises(RuntimeError):
            self.service().ensure()
        popen.assert_not_called()

    @patch("desktop.service.socket.create_connection", side_effect=OSError)
    @patch("desktop.service.shutil.which", return_value=None)
    @patch.dict(os.environ, {}, clear=True)
    def test_missing_node_does_not_start_process(self, which, connect):
        with self.assertRaisesRegex(RuntimeError, "Node.js"):
            self.service().ensure()

    @patch("desktop.service.socket.create_connection", side_effect=OSError)
    @patch("desktop.service.shutil.which", return_value="node")
    @patch("desktop.service.Path.is_dir", return_value=False)
    def test_missing_dependencies_fail_before_spawning(self, is_dir, which, connect):
        with self.assertRaisesRegex(RuntimeError, "npm.cmd ci"):
            self.service().ensure()

    def test_close_only_terminates_owned_frontend(self):
        service = self.service()
        service.process = MagicMock()
        service.process.poll.return_value = None
        service.process.stdin = None
        service.close()
        service.process.terminate.assert_called_once()
        service.process.kill.assert_not_called()

    def test_exited_frontend_is_not_terminated_again(self):
        service = self.service()
        service.process = MagicMock()
        service.process.poll.return_value = 0
        service.close()
        service.process.terminate.assert_not_called()

    def test_owned_frontend_receives_graceful_shutdown_before_termination(self):
        service = self.service()
        service.process = MagicMock()
        service.process.poll.return_value = None
        service.close()
        service.process.stdin.write.assert_called_once_with(b"shutdown\n")
        service.process.terminate.assert_not_called()

    def test_unresponsive_owned_frontend_uses_bounded_cleanup(self):
        service = self.service()
        service.process = MagicMock()
        service.process.poll.return_value = None
        service.process.stdin = None
        service.process.wait.side_effect = [subprocess.TimeoutExpired("vite", 5), 0]
        service.close()
        service.process.kill.assert_called_once()

    @unittest.skipUnless(os.name == "nt", "Windows文件锁测试")
    def test_single_instance_lock_releases_without_deleting_file(self):
        path = ROOT / "desktop/artifacts/unit" / f"lock-{time.time_ns()}"
        first, second = InstanceLock(path), InstanceLock(path)
        try:
            self.assertTrue(first.acquire())
            self.assertFalse(second.acquire())
            first.close()
            self.assertTrue(second.acquire())
        finally:
            first.close()
            second.close()
        self.assertTrue(path.exists())


if __name__ == "__main__":
    unittest.main()
