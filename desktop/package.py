"""单EXE构建与体积验收；默认只检查，不下载或安装工具。"""

import argparse
from datetime import datetime
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

from desktop.service import ROOT
from desktop.toolchain import inspect


LIMIT = 50_000_000


def validate_size(path):
    size = path.stat().st_size
    with path.open("rb") as stream:
        digest = hashlib.file_digest(stream, "sha256").hexdigest()
    return {"file": str(path), "bytes": size, "limit_bytes": LIMIT,
            "within_limit": size <= LIMIT, "sha256": digest}


def main():
    parser = argparse.ArgumentParser(description="T3单文件开发验证构建")
    parser.add_argument("--build", action="store_true", help="显式执行构建；默认仅预检")
    parser.add_argument("--output-root", type=Path, default=ROOT / "desktop/artifacts")
    parser.add_argument("--verify-exe", type=Path, help="只核验已有完整EXE，不执行构建")
    args = parser.parse_args()
    if args.verify_exe:
        result = validate_size(args.verify_exe)
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 0 if result["within_limit"] else 3
    state = inspect()
    state["python"] = sys.executable
    state["limit_bytes"] = LIMIT
    print(json.dumps(state, ensure_ascii=False, indent=2))
    if not args.build:
        return 0
    if state["blockers"]:
        print("构建暂缓：工具链或资源条件未满足，未启动编译。")
        return 2
    npm = shutil.which("npm.cmd")
    if not npm:
        raise RuntimeError("未找到npm.cmd")
    sys.path.insert(0, str(ROOT / "teach-studio/scripts"))
    from background_guard import cpu_job, acquire_lock, snapshot, violations

    lock = acquire_lock()
    kernel, job = cpu_job()
    output = args.output_root.resolve() / datetime.now().strftime("single-exe-%Y%m%d-%H%M%S-%f")
    output.mkdir(parents=True, exist_ok=False)
    environment = os.environ.copy()
    environment.update(CARGO_BUILD_JOBS="1", NODE_OPTIONS="--max-old-space-size=256")
    journal = output / "build.log"

    def run(command, cwd=ROOT):
        if violations(snapshot()):
            raise RuntimeError("资源门槛未满足，停止启动下一构建步骤；已有文件全部保留")
        with journal.open("ab") as stream:
            subprocess.run(command, cwd=cwd, env=environment, stdin=subprocess.DEVNULL,
                           stdout=stream, stderr=stream, creationflags=subprocess.CREATE_NO_WINDOW, check=True)

    try:
        for folder in ("host-pc", "teach-studio"):
            run([npm, "run", "build"], ROOT / folder / "frontend")
        command = [sys.executable, "-m", "PyInstaller", "--noconfirm", "--onefile", "--noconsole",
                   "--noupx", "--name", "t3-backend", "--distpath", str(output / "python-dist"),
                   "--workpath", str(output / "python-work"), "--specpath", str(output),
                   "--paths", str(ROOT), "--paths", str(ROOT / "host-pc/backend"),
                   "--paths", str(ROOT / "shared/device"),
                   "--paths", str(ROOT / "teach-studio/ros2_ws/src/robot_core"),
                   "--paths", str(ROOT / "teach-studio/scripts")]
        for name in ("PyQt5", "PyQt6", "PySide2", "PySide6", "webview", "tkinter", "numpy", "scipy", "matplotlib", "pandas", "IPython"):
            command.extend(["--exclude-module", name])
        for name in ("app.main", "background_guard", "uvicorn.logging", "uvicorn.loops.asyncio",
                     "uvicorn.protocols.http.h11_impl", "uvicorn.protocols.websockets.websockets_sansio_impl",
                     "uvicorn.lifespan.on"):
            command.extend(["--hidden-import", name])
        for edition, folder in (("local", "host-pc"), ("ros2", "teach-studio")):
            command.extend(["--add-data", f"{ROOT / folder / 'frontend/dist'};frontend/{edition}"])
        command.append(str(ROOT / "desktop/sidecar_entry.py"))
        run(command)
        run([sys.executable, "-m", "desktop.smoke", "--exe", str(output / "python-dist/t3-backend.exe"),
             "--folder", str(output / "frozen-smoke")])
        environment["T3_SIDECAR_PAYLOAD"] = str(output / "python-dist/t3-backend.exe")
        environment["CARGO_TARGET_DIR"] = str(output / "rust-target")
        run([state["cargo"], "build", "--release", "--manifest-path", str(ROOT / "desktop/tauri/Cargo.toml")])
        delivery = output / "delivery"
        delivery.mkdir()
        executable = delivery / "T3控制台.exe"
        shutil.copy2(output / "rust-target/release/t3-desktop.exe", executable)
        result = validate_size(executable)
        (output / "size.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 0 if result["within_limit"] else 3
    finally:
        kernel.CloseHandle(job)
        lock.close()


if __name__ == "__main__":
    raise SystemExit(main())
