"""后台命令限额与资源门槛；不操作桌面，不在资源告警时终止控制进程。"""

import argparse
import ctypes
from ctypes import wintypes
from datetime import datetime
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time

import psutil


VERSION = "1.0.0"
MIN_AVAILABLE_MIB = 1536
MAX_HOST_MEMORY_PERCENT = 90
MAX_TEST_CPU_PERCENT = 10
MAX_TEST_MEMORY_PERCENT = 10


def emit(path, event, **fields):
    row = {"at": datetime.now().astimezone().isoformat(), "event": event, **fields}
    with path.open("a", encoding="utf-8") as stream:
        stream.write(json.dumps(row, ensure_ascii=False) + "\n")
    return row


def snapshot(vm_pid=None):
    memory = psutil.virtual_memory()
    group = {os.getpid(): psutil.Process()}
    group.update({p.pid: p for p in psutil.Process().children(recursive=True)})
    if vm_pid is not None:
        vm = psutil.Process(vm_pid)
        if vm.name().lower() != "vmware-vmx.exe":
            raise RuntimeError("指定进程不是VMware虚拟机")
        group[vm_pid] = vm
    rss = 0
    cpu_seconds = 0.0
    for process in group.values():
        try:
            rss += process.memory_info().rss
            cpu = process.cpu_times()
            cpu_seconds += cpu.user + cpu.system
        except psutil.NoSuchProcess:
            continue
    return {
        "monotonic": time.monotonic(),
        "host_memory_percent": memory.percent,
        "available_mib": memory.available / 1048576,
        "test_memory_percent": rss / memory.total * 100,
        "cpu_seconds": cpu_seconds,
        "logical_cpus": psutil.cpu_count(),
        "pids": sorted(group),
    }


def violations(current, previous=None):
    reasons = []
    if current["available_mib"] < MIN_AVAILABLE_MIB:
        reasons.append("宿主机可用内存不足1536 MiB")
    if current["host_memory_percent"] > MAX_HOST_MEMORY_PERCENT:
        reasons.append("宿主机内存占用超过90%")
    if current["test_memory_percent"] > MAX_TEST_MEMORY_PERCENT:
        reasons.append("测试组工作集超过宿主机内存10%")
    if previous is not None:
        elapsed = current["monotonic"] - previous["monotonic"]
        if elapsed > 0:
            current["test_cpu_percent"] = max(
                0, current["cpu_seconds"] - previous["cpu_seconds"]
            ) / elapsed / current["logical_cpus"] * 100
            if current["test_cpu_percent"] > MAX_TEST_CPU_PERCENT:
                reasons.append("测试组CPU采样超过宿主机10%")
    return reasons


def cpu_job():
    """先将本进程加入2%硬限额，后续子进程继承，失败则不启动命令。"""
    if sys.platform != "win32":
        raise RuntimeError("此启动器仅用于Windows；虚拟机使用t3-tests.slice")

    class CpuRate(ctypes.Structure):
        _fields_ = [("ControlFlags", wintypes.DWORD), ("CpuRate", wintypes.DWORD)]

    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel.CreateJobObjectW.argtypes = [ctypes.c_void_p, wintypes.LPCWSTR]
    kernel.CreateJobObjectW.restype = wintypes.HANDLE
    kernel.SetInformationJobObject.argtypes = [
        wintypes.HANDLE, ctypes.c_int, ctypes.c_void_p, wintypes.DWORD
    ]
    kernel.SetInformationJobObject.restype = wintypes.BOOL
    kernel.QueryInformationJobObject.argtypes = [
        wintypes.HANDLE, ctypes.c_int, ctypes.c_void_p,
        wintypes.DWORD, ctypes.POINTER(wintypes.DWORD),
    ]
    kernel.QueryInformationJobObject.restype = wintypes.BOOL
    kernel.AssignProcessToJobObject.argtypes = [wintypes.HANDLE, wintypes.HANDLE]
    kernel.AssignProcessToJobObject.restype = wintypes.BOOL
    kernel.GetCurrentProcess.restype = wintypes.HANDLE
    kernel.CloseHandle.argtypes = [wintypes.HANDLE]
    kernel.CloseHandle.restype = wintypes.BOOL
    handle = kernel.CreateJobObjectW(None, None)
    if not handle:
        raise ctypes.WinError(ctypes.get_last_error())
    try:
        limits = CpuRate(0x1 | 0x4, 200)
        if not kernel.SetInformationJobObject(handle, 15, ctypes.byref(limits), ctypes.sizeof(limits)):
            raise ctypes.WinError(ctypes.get_last_error())
        verified = CpuRate()
        if not kernel.QueryInformationJobObject(
            handle, 15, ctypes.byref(verified), ctypes.sizeof(verified), None
        ):
            raise ctypes.WinError(ctypes.get_last_error())
        if (verified.ControlFlags, verified.CpuRate) != (5, 200):
            raise RuntimeError("CPU硬限额回读不一致")
        if not kernel.AssignProcessToJobObject(handle, kernel.GetCurrentProcess()):
            raise ctypes.WinError(ctypes.get_last_error())
        psutil.Process().nice(psutil.BELOW_NORMAL_PRIORITY_CLASS)
        return kernel, handle
    except BaseException:
        kernel.CloseHandle(handle)
        raise


def acquire_lock():
    """所有启动器共用一把锁，避免多份2%额度叠加。"""
    import msvcrt

    stream = (Path(tempfile.gettempdir()) / "t3-background-test.lock").open("a+b")
    try:
        stream.seek(0, 2)
        if stream.tell() == 0:
            stream.write(b"0")
            stream.flush()
        stream.seek(0)
        msvcrt.locking(stream.fileno(), msvcrt.LK_NBLCK, 1)
        return stream
    except BaseException:
        stream.close()
        raise RuntimeError("已有后台测试启动器运行，不重复启动")


def run(args):
    if args.observe_seconds < 0 or args.observe_seconds > 300:
        raise ValueError("只读观察时长应为0至300秒")
    if args.observe_seconds and args.command:
        raise ValueError("只读观察模式不能同时指定测试命令")
    lock = acquire_lock()
    args.folder.mkdir(parents=True, exist_ok=False)
    journal = args.folder / "resources.jsonl"
    hold = args.folder / "resource-hold.json"
    kernel, handle = cpu_job()
    child = None
    try:
        previous = snapshot(args.vm_pid)
        time.sleep(2)
        current = snapshot(args.vm_pid)
        reasons = violations(current, previous)
        emit(journal, "preflight", version=VERSION, cpu_hard_cap_percent=2,
             snapshot=current, reasons=reasons)
        if args.observe_seconds:
            deadline = time.monotonic() + args.observe_seconds
            observed_reasons = bool(reasons)
            while time.monotonic() < deadline:
                time.sleep(min(5, max(0, deadline - time.monotonic())))
                previous, current = current, snapshot(args.vm_pid)
                reasons = violations(current, previous)
                observed_reasons = observed_reasons or bool(reasons)
                emit(journal, "observation", snapshot=current, reasons=reasons)
            emit(journal, "observation_finished", tests_started=False)
            print("只读观察完成，未启动设备测试。", flush=True)
            return 2 if observed_reasons else 0
        if reasons:
            emit(hold, "blocked", reasons=reasons)
            print("资源门槛未通过，未启动测试。详见资源日志。", flush=True)
            return 2
        if not args.command:
            print("资源检查通过，未启动设备测试。", flush=True)
            return 0
        environment = os.environ.copy()
        for name in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS", "NUMEXPR_NUM_THREADS"):
            environment[name] = "1"
        command = args.command[1:] if args.command[0] == "--" else args.command
        if not command:
            raise ValueError("未提供后台命令")
        with (args.folder / "stdout.log").open("xb") as output, (args.folder / "stderr.log").open("xb") as errors:
            child = subprocess.Popen(
                command, stdin=subprocess.DEVNULL, stdout=output, stderr=errors,
                env=environment, creationflags=subprocess.CREATE_NO_WINDOW,
            )
            emit(journal, "started", pid=child.pid)
            previous = snapshot(args.vm_pid)
            while child.poll() is None:
                time.sleep(5)
                current = snapshot(args.vm_pid)
                reasons = violations(current, previous)
                emit(journal, "sample", snapshot=current, reasons=reasons)
                if reasons:
                    emit(hold, "hold_new_cases", reasons=reasons)
                previous = current
            emit(journal, "finished", returncode=child.returncode)
            return child.returncode
    finally:
        # 不启用关闭句柄即杀进程；机械臂控制链路不能因监护退出被强杀。
        kernel.CloseHandle(handle)
        lock.close()


def main():
    parser = argparse.ArgumentParser(description="后台测试资源检查与限额")
    parser.add_argument("--folder", required=True, type=Path)
    parser.add_argument("--vm-pid", type=int)
    parser.add_argument("--observe-seconds", type=float, default=0)
    parser.add_argument("command", nargs=argparse.REMAINDER)
    args = parser.parse_args()
    try:
        return run(args)
    except Exception as error:
        print(f"后台测试未能继续：{error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
