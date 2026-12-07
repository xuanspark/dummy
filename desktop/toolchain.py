"""只检查本机构建条件，不自动安装软件。"""

import os
import importlib.util
from pathlib import Path
import shutil

import psutil


def inspect():
    cargo = shutil.which("cargo.exe") or shutil.which("cargo")
    if not cargo:
        candidate = Path(os.environ.get("USERPROFILE", "")) / ".cargo/bin/cargo.exe"
        cargo = str(candidate) if candidate.is_file() else None
    vswhere = Path(os.environ.get("ProgramFiles(x86)", "C:/Program Files (x86)")) / "Microsoft Visual Studio/Installer/vswhere.exe"
    memory = psutil.virtual_memory()
    blockers = []
    if not cargo:
        blockers.append("未安装Rust/Cargo")
    if not shutil.which("cl.exe") and not vswhere.is_file():
        blockers.append("未发现Microsoft C++构建工具，需在具备工具链后核验")
    if memory.available < 1536 * 1048576 or memory.percent > 90:
        blockers.append("可用内存不足1536 MiB或宿主机内存占用超过90%，暂停编译")
    missing = []
    for name in ("anyio._core._eventloop", "pydantic_core", "httpx", "websockets", "serial", "psutil", "PyInstaller"):
        try:
            if importlib.util.find_spec(name) is None:
                missing.append(name)
        except (ImportError, ValueError):
            missing.append(name)
    if missing:
        blockers.append("当前Python环境依赖不完整：" + "、".join(missing))
    return {"cargo": cargo, "available_mib": round(memory.available / 1048576, 1),
            "host_memory_percent": memory.percent, "blockers": blockers}
