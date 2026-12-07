"""轻量隔离测试入口；限制CPU，不清空或复用现场数据库。"""

from datetime import datetime
import json
import sys
import threading
import time
import unittest

from desktop.service import InstanceLock, ROOT


def main():
    sys.path.insert(0, str(ROOT / "teach-studio/scripts"))
    from background_guard import cpu_job, snapshot

    # 既有现场服务持有全局测试锁。此锁仅覆盖独立的软件验证，不接触现场服务。
    lock = InstanceLock(ROOT / "desktop/artifacts/sidecar-verification.lock")
    if not lock.acquire():
        raise RuntimeError("已有侧车软件验证运行，请等待其结束")
    kernel, job = cpu_job()
    start = time.monotonic()
    before = snapshot()
    samples = [before]
    stop = threading.Event()

    def observe():
        while not stop.wait(0.5):
            samples.append(snapshot())

    monitor = threading.Thread(target=observe, daemon=True)
    monitor.start()
    folder = ROOT / "desktop/artifacts" / datetime.now().strftime("verify-%Y%m%d-%H%M%S-%f")
    folder.mkdir(parents=True)
    try:
        suite = unittest.defaultTestLoader.discover(str(ROOT / "desktop/tests"), pattern="test_*.py", top_level_dir=str(ROOT))
        with (folder / "tests.log").open("w", encoding="utf-8") as log:
            result = unittest.TextTestRunner(stream=log, verbosity=2).run(suite)
        after = snapshot()
        elapsed = time.monotonic() - start
        record = {"tests": result.testsRun, "failures": len(result.failures), "errors": len(result.errors),
                  "successful": result.wasSuccessful(), "elapsed_seconds": elapsed,
                  "cpu_hard_cap_percent": 2, "before": before, "after": after,
                  "parent_average_cpu_percent": (after["cpu_seconds"] - before["cpu_seconds"]) / elapsed / after["logical_cpus"] * 100,
                  "peak_sampled_test_memory_percent": max(row["test_memory_percent"] for row in samples + [after]),
                  "test_log": str(folder / "tests.log")}
        (folder / "result.json").write_text(json.dumps(record, ensure_ascii=False, indent=2), encoding="utf-8")
        (folder / "resources.json").write_text(json.dumps(samples, indent=2), encoding="utf-8")
        print(json.dumps(record, ensure_ascii=False, indent=2))
        return 0 if result.wasSuccessful() else 1
    finally:
        stop.set()
        monitor.join(timeout=2)
        kernel.CloseHandle(job)
        lock.close()


if __name__ == "__main__":
    raise SystemExit(main())
