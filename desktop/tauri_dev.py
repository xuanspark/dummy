"""Tauri开发入口；复用Vue热更新服务，不自动连接串口。"""

import argparse
from datetime import datetime
import json
import os
from pathlib import Path
import subprocess
import sys

from desktop.service import DesktopConfig, FrontendService, ROOT
from desktop.toolchain import inspect


def main():
    parser = argparse.ArgumentParser(description="Tauri开发窗口，保留Vue热更新")
    parser.add_argument("--edition", choices=("local", "ros2"), default="local")
    parser.add_argument("--backend-url")
    parser.add_argument("--frontend-port", type=int)
    parser.add_argument("--show", action="store_true")
    parser.add_argument("--check", action="store_true", help="仅检查，不编译或打开窗口")
    args = parser.parse_args()
    config = DesktopConfig(args.edition, args.frontend_port, args.backend_url)
    state = inspect()
    print(json.dumps(state, ensure_ascii=False, indent=2))
    if args.check:
        return 0
    if state["blockers"]:
        print("启动暂缓：请先解决以上构建条件；本程序不会自动安装工具。")
        return 2
    sys.path.insert(0, str(ROOT / "teach-studio/scripts"))
    from background_guard import cpu_job, acquire_lock

    lock = acquire_lock()
    kernel, job = cpu_job()
    folder = ROOT / "desktop/artifacts" / datetime.now().strftime("tauri-dev-%Y%m%d-%H%M%S-%f")
    service = FrontendService(config, folder)
    try:
        metadata = service.ensure()
        # 复用既有后端，关闭窗口不停止后端；缺失时由使用者独立启动。
        print(f"开发页面：{config.url}；后端：{metadata['backend']}")
        environment = os.environ.copy()
        environment.update(T3_DEV_URL=config.url, CARGO_BUILD_JOBS="1")
        command = [state["cargo"], "run", "--manifest-path", str(ROOT / "desktop/tauri/Cargo.toml"),
                   "--", "--edition", args.edition]
        if args.show:
            command.append("--show")
        flags = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0
        with (folder / "tauri.stdout.log").open("ab") as output, (folder / "tauri.stderr.log").open("ab") as errors:
            return subprocess.call(command, cwd=ROOT, env=environment, stdin=subprocess.DEVNULL,
                                   stdout=output, stderr=errors, creationflags=flags)
    finally:
        service.close()
        kernel.CloseHandle(job)
        lock.close()


if __name__ == "__main__":
    raise SystemExit(main())
