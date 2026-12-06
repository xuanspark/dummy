"""验证资源边界及启动失败路径，不连接机械臂。"""

import argparse
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import background_guard as guard


def reading(**fields):
    return {
        "available_mib": 3000, "host_memory_percent": 70,
        "test_memory_percent": 6, "cpu_seconds": 10,
        "monotonic": 10, "logical_cpus": 16, **fields,
    }


class ResourceGuardTests(unittest.TestCase):
    def setUp(self):
        self.lock_root = tempfile.mkdtemp(prefix="t3-guard-isolated-lock-")
        self.lock_patch = patch.object(guard.tempfile, "gettempdir", return_value=self.lock_root)
        self.lock_patch.start()
        self.addCleanup(self.lock_patch.stop)

    def test_cpu_is_normalized_to_host(self):
        before = reading(cpu_seconds=0, monotonic=0)
        current = reading(cpu_seconds=1, monotonic=1)
        self.assertEqual([], guard.violations(current, before))
        self.assertEqual(6.25, current["test_cpu_percent"])
        self.assertTrue(guard.violations(reading(cpu_seconds=2, monotonic=1), before))

    def test_memory_pressure_blocks(self):
        self.assertTrue(guard.violations(reading(available_mib=1535)))
        self.assertTrue(guard.violations(reading(host_memory_percent=91)))
        self.assertTrue(guard.violations(reading(test_memory_percent=10.01)))
        self.assertFalse(guard.violations(reading(
            available_mib=1536, host_memory_percent=90, test_memory_percent=10
        )))

    def test_preflight_failure_never_launches(self):
        # 保留本轮临时验证文件，不执行删除或自动清理。
        temporary = tempfile.mkdtemp(prefix="t3-resource-guard-")
        args = argparse.Namespace(
            folder=Path(temporary) / "blocked", vm_pid=None,
            command=["unexpected-command"], observe_seconds=0,
        )
        with patch.object(guard, "snapshot", return_value=reading(available_mib=1000)), \
                patch.object(guard.time, "sleep"), \
                patch.object(guard.subprocess, "Popen") as spawn:
            self.assertEqual(2, guard.run(args))
            spawn.assert_not_called()
            self.assertTrue((args.folder / "resource-hold.json").is_file())

    def test_singleton_lock(self):
        first = guard.acquire_lock()
        try:
            with self.assertRaises(RuntimeError):
                guard.acquire_lock()
        finally:
            first.close()

    def test_command_has_no_console_or_standard_input(self):
        temporary = tempfile.mkdtemp(prefix="t3-resource-launch-")
        args = argparse.Namespace(
            folder=Path(temporary) / "launch", vm_pid=None,
            command=["--", "python", "safe-command.py"], observe_seconds=0,
        )
        with patch.object(guard, "snapshot", return_value=reading()), \
                patch.object(guard.time, "sleep"), \
                patch.object(guard.subprocess, "Popen") as spawn:
            spawn.return_value.pid = 12345
            spawn.return_value.poll.return_value = 0
            spawn.return_value.returncode = 0
            self.assertEqual(0, guard.run(args))
            self.assertEqual(["python", "safe-command.py"], spawn.call_args.args[0])
            options = spawn.call_args.kwargs
            self.assertEqual(guard.subprocess.CREATE_NO_WINDOW, options["creationflags"])
            self.assertEqual(guard.subprocess.DEVNULL, options["stdin"])
            self.assertEqual("1", options["env"]["OMP_NUM_THREADS"])


if __name__ == "__main__":
    unittest.main()
