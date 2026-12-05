"""复用已验证的串口采集器，进行可停止的有人监护连续运动。"""

import argparse
from datetime import datetime
import json
from pathlib import Path
import sys
import time


ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "shared" / "device"))

from paper_live_bench import Bench


class ContinuousBench(Bench):
    def __init__(self, folder, port):
        super().__init__(folder, port)
        self.stop_file = self.folder / "停止请求.flag"
        self.progress_file = self.folder / "实时进度.json"
        self.last_report = 0
        self.started_monotonic = None
        self.max_joint_error = 0

    def event(self, case, **data):
        row = {"at": datetime.now().astimezone().isoformat(), "case": case, **data}
        self.cases.write(json.dumps(row, ensure_ascii=False) + "\n")
        if "max_error_deg" in data:
            self.max_joint_error = max(self.max_joint_error, data["max_error_deg"])
        if case == "C04_started":
            self.started_monotonic = time.monotonic()
        if case in {"C04_started", "C04_cycle", "C04_completed", "session_aborted", "cleanup", "session_complete"}:
            progress = {**row, "max_joint_readback_error_deg": self.max_joint_error,
                        "elapsed_s": data.get("elapsed_s", time.monotonic() - self.started_monotonic if self.started_monotonic else 0),
                        "process_cpu_s": time.process_time(), "process_id": __import__("os").getpid()}
            with self.progress_file.open("w", encoding="utf-8") as output:
                json.dump(progress, output, ensure_ascii=False, indent=2)
            now = time.monotonic()
            if case != "C04_cycle" or now - self.last_report >= 60:
                print(json.dumps(progress, ensure_ascii=False), flush=True)
                self.last_report = now
        return row

    def move(self, target, group, speed=2):
        if self.stop_file.exists():
            raise RuntimeError("收到人工停止请求，终止连续测试，不自动恢复")
        return super().move(target, group, speed)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--folder", required=True, type=Path)
    parser.add_argument("--port", default="COM3")
    parser.add_argument("--minutes", type=float, default=60)
    args = parser.parse_args()
    if not 0 < args.minutes <= 120:
        parser.error("连续测试时间必须大于0且不超过120分钟")
    if args.folder.exists():
        parser.error("必须使用新目录，不能将多段运行拼接为一次连续试验")
    bench = ContinuousBench(args.folder, args.port)
    bench.event("test_conditions", requested_minutes=args.minutes, supervised=True, unloaded=True,
                motion_path="HOME姿态，仅J1依次2°、−2°、0°", speed_parameter=2,
                max_joint_error_deg=0.5, query_timeout_s=2, motion_timeout_s=60,
                online_nodes_required=7, stop_file=str(bench.stop_file),
                power_supply="操作者提供12V/6A规格，未作为实测电压电流", fixture="操作者确认物理配重固定",
                observer_scope="发热及机械异常由现场监护确认；程序采集控制器状态，不假定具有温度传感器",
                page_observation="本试验是独立串口运动链路，未驱动Web页面，不报告页面无响应次数为0")
    bench.run(resume=True, stability_only=True, stability_minutes=args.minutes)


if __name__ == "__main__":
    main()
