"""论文实验的J7只读采样归档；不发送串口命令，不修改设备状态。"""

from datetime import datetime
import json
from pathlib import Path
import threading
import time
from typing import Any, TypedDict

from j7_mode_comparison import parse_samples


class CaptureSnapshot(TypedDict):
    stlink: dict[str, Any] | None
    stlink_age_s: float | None
    stlink_samples: int
    stlink_error: str | None


class J7Capture:
    def __init__(self, source, folder, context=None):
        self.source = Path(source)
        self.folder = Path(folder)
        self.context = context or (lambda: {})
        self.lock = threading.RLock()
        self.stop_event = threading.Event()
        self.thread = None
        self.last_ms = None
        self.last_advanced = None
        self.latest_sample = None
        self.error = None
        self.count = 0
        self.output = (self.folder / "j7_samples.jsonl").open("x", encoding="utf-8", buffering=1)

    def consume(self):
        with self.source.open("rb") as stream:
            prefix = stream.read(2)
            stream.seek(0, 2)
            offset = max(0, stream.tell() - 65536)
            if prefix == b"\xff\xfe":
                offset -= offset % 2
            stream.seek(offset)
            data = stream.read()
        text = data.decode("utf-16-le" if prefix == b"\xff\xfe" else "utf-8-sig", errors="replace")
        rows = parse_samples(text)
        with self.lock:
            for sample in rows:
                if self.last_ms is not None and sample["sample_ms"] <= self.last_ms:
                    continue
                # 此时间为本机接收时间；精确设备间隔使用sample_ms和tick。
                record = dict(timestamp=datetime.now().astimezone().isoformat(),
                              received_monotonic=time.monotonic(),
                              source=str(self.source.resolve()),
                              **self.context(), stlink=sample)
                self.output.write(json.dumps(record, ensure_ascii=False) + "\n")
                self.latest_sample = sample
                self.last_ms = sample["sample_ms"]
                self.last_advanced = time.monotonic()
                self.count += 1
            age = None if self.last_advanced is None else time.monotonic() - self.last_advanced
            self.error = "ST-Link超过5秒未更新，诊断采样存在缺口" if age is None or age > 5 else None

    def snapshot(self) -> CaptureSnapshot:
        with self.lock:
            age = None if self.last_advanced is None else max(0, time.monotonic() - self.last_advanced)
            return {
                "stlink": dict(self.latest_sample) if self.latest_sample else None,
                "stlink_age_s": age,
                "stlink_samples": self.count,
                "stlink_error": self.error if age is None or age <= 5 else "ST-Link超过5秒未更新，诊断采样存在缺口",
            }

    def start(self):
        self.consume()
        self.thread = threading.Thread(target=self.run, name="j7-readonly-capture", daemon=True)
        self.thread.start()

    def run(self):
        while not self.stop_event.wait(0.2):
            try:
                self.consume()
            except Exception as error:
                with self.lock:
                    self.error = str(error)

    def close(self):
        self.stop_event.set()
        if self.thread is not None:
            self.thread.join(timeout=3)
            if self.thread.is_alive():
                raise RuntimeError("J7归档线程尚未结束，暂不关闭记录文件")
        with self.lock:
            if not self.output.closed:
                self.output.close()
