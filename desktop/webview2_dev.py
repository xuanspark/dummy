"""原生WebView2开发入口：Vue热更新、Python侧车和退出清理由本程序统一管理。"""

import argparse
from datetime import datetime
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import time
import threading
import traceback
from urllib.request import ProxyHandler, Request, build_opener

from desktop.service import DesktopConfig, EDITIONS, FrontendService, InstanceLock, ROOT, ROS_SCRIPTS

VERSION = "0.2.2"

def parse_args():
    parser = argparse.ArgumentParser(description="T3原生WebView2开发窗口")
    parser.add_argument("--edition", choices=EDITIONS, default="local")
    parser.add_argument("--frontend-port", type=int)
    parser.add_argument("--backend-url", default=os.environ.get("T3_BACKEND_URL"))
    parser.add_argument("--show", action="store_true")
    parser.add_argument("--devtools", action="store_true")
    parser.add_argument("--verify-directory", type=Path, help="仅软件验收使用，不启用网络调试")
    parser.add_argument("--data-dir", type=Path, help="独立开发数据库目录")
    parser.add_argument("--backend-port", type=int, default=0)
    parser.add_argument("--no-reload", action="store_true")
    return parser.parse_args()


def wait_ready(path, process, timeout=45):
    deadline = time.monotonic() + timeout
    last = "未生成侧车就绪文件"
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError(f"Python侧车启动失败，退出码{process.returncode}：{last}")
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError) as error:
            last = str(error)
            time.sleep(0.2)
    raise TimeoutError(f"等待Python侧车超时：{last}")


def request_shutdown(session):
    if not session:
        return False
    request = Request(session["url"] + "/__desktop/shutdown", data=b"", method="POST",
                      headers={"x-desktop-token": session["token"]})
    try:
        with build_opener(ProxyHandler({})).open(request, timeout=5):
            return True
    except Exception:
        return False


def find_webview2():
    candidates = []
    python_home = Path(sys.prefix)
    for root in (python_home, Path(os.environ.get("T3_PYTHON_HOME", ""))):
        if root:
            candidates.append(root / "Lib" / "site-packages" / "webview" / "lib")
    for candidate in candidates:
        core = candidate / "Microsoft.Web.WebView2.Core.dll"
        forms = candidate / "Microsoft.Web.WebView2.WinForms.dll"
        loader = candidate / "runtimes" / "win-x64" / "native" / "WebView2Loader.dll"
        if core.is_file() and forms.is_file() and loader.is_file():
            return candidate, loader
    raise RuntimeError("未找到WebView2 .NET组件，请确认Python环境中的webview依赖已安装")


def compile_host(output):
    source = ROOT / "desktop/webview2/Host.cs"
    manifest = source.with_suffix(".manifest")
    configuration = source.with_suffix(".config")
    output.parent.mkdir(parents=True, exist_ok=True)
    current = output.exists() and output.stat().st_mtime >= max(path.stat().st_mtime for path in (source, manifest))
    compiler = Path(os.environ.get("T3_CSC", r"C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"))
    if not compiler.is_file():
        raise RuntimeError("未找到系统C#编译器csc.exe")
    library, loader = find_webview2()
    command = [str(compiler), "/nologo", "/target:winexe", "/platform:x64", "/codepage:65001", f"/out:{output}",
               f"/win32manifest:{manifest}",
               "/reference:System.dll", "/reference:System.Core.dll",
               "/reference:System.Web.Extensions.dll",
               "/reference:System.Drawing.dll", "/reference:System.Windows.Forms.dll",
               f"/reference:{library / 'Microsoft.Web.WebView2.Core.dll'}",
               f"/reference:{library / 'Microsoft.Web.WebView2.WinForms.dll'}", str(source)]
    if not current:
        result = subprocess.run(command, cwd=ROOT, capture_output=True, text=True)
        if result.returncode:
            raise RuntimeError("原生窗口编译失败：" + result.stdout + result.stderr)
    for component in (library / "Microsoft.Web.WebView2.Core.dll", library / "Microsoft.Web.WebView2.WinForms.dll", loader):
        if not (output.parent / component.name).is_file():
            shutil.copy2(component, output.parent)
    target_configuration = output.with_suffix(output.suffix + ".config")
    if not target_configuration.exists() or target_configuration.read_bytes() != configuration.read_bytes():
        shutil.copy2(configuration, target_configuration)
    (output.parent / "launch.json").write_text(json.dumps({"python": sys.executable, "root": str(ROOT), "edition": "local"}), encoding="utf-8")
    return output


class BackendService:
    """只管理本次启动的侧车；重载必须通过相同的退出保护。"""

    def __init__(self, args, folder, emit):
        self.args = args
        self.folder = folder
        self.data_dir = (args.data_dir or ROOT / "desktop/artifacts" / f"development-{args.edition}").resolve()
        self.ready_file = self.data_dir / "ready.json"
        self.process = None
        self.session = None
        self.port = args.backend_port
        self.emit = emit

    def start(self):
        # 每次使用新的就绪文件，避免上次退出后残留文件被当作启动成功。
        self.ready_file = self.folder / f"sidecar-ready-{time.time_ns()}.json"
        command = [sys.executable, "-m", "desktop.sidecar", "--edition", self.args.edition,
                   "--development", "--development-origin", DesktopConfig(self.args.edition, self.args.frontend_port).url,
                   "--data-dir", str(self.data_dir), "--ready-file", str(self.ready_file), "--port", str(self.port)]
        if self.args.backend_url:
            command += ["--backend-url", self.args.backend_url]
        with (self.folder / "sidecar.stdout.log").open("ab") as stdout, (self.folder / "sidecar.stderr.log").open("ab") as stderr:
            self.process = subprocess.Popen(command, cwd=ROOT, stdout=stdout, stderr=stderr,
                                           stdin=subprocess.DEVNULL, creationflags=subprocess.CREATE_NO_WINDOW)
        candidate = wait_ready(self.ready_file, self.process)
        request = Request(candidate["url"] + "/__desktop/health", headers={"x-desktop-token": candidate["token"]})
        with build_opener(ProxyHandler({})).open(request, timeout=5) as response:
            if json.load(response).get("application") != "t3-sidecar":
                raise RuntimeError("侧车身份核验失败")
        self.session = candidate
        self.port = int(candidate["url"].rsplit(":", 1)[1])
        pending = self.folder / "current-sidecar.pending"
        pending.write_text(json.dumps(candidate), encoding="utf-8")
        pending.replace(self.folder / "current-sidecar.json")
        self.emit("backend_ready", pid=self.process.pid, url=candidate["url"], mode=candidate["mode"])

    def stop(self):
        if not self.process or self.process.poll() is not None:
            return True
        if not request_shutdown(self.session):
            self.emit("backend_retained", reason="退出检查未通过，保留控制进程")
            return False
        try:
            self.process.wait(timeout=15)
            self.emit("backend_stopped", pid=self.process.pid)
            return True
        except subprocess.TimeoutExpired:
            self.emit("backend_retained", reason="已请求退出，仍在等待安全收尾")
            return False


def source_signature(edition="local"):
    # 不遍历WebView2缓存和编译目录，避免每轮监视扫描大量运行文件。
    paths = [ROOT / "desktop" / name for name in ("sidecar.py", "service.py", "resources.py")]
    backend = DesktopConfig(edition).backend_path
    roots = [backend / "app", backend / "robot_link"]
    if edition == "local":
        roots.append(backend / "robot_core")
    else:
        workspace = backend / "ros2_ws/src"
        roots.extend([workspace / "robot_core/robot_core", workspace / "robot_nodes/robot_nodes"])
    for root in roots:
        for directory, folders, filenames in os.walk(root):
            folders[:] = [name for name in folders if name not in {"__pycache__", "artifacts", "tests"}]
            paths.extend(Path(directory) / name for name in filenames if name.endswith(".py"))
    return tuple((str(path), path.stat().st_mtime_ns, path.stat().st_size) for path in sorted(paths))


def watch_backend(backend, stop, emit):
    signature = source_signature(backend.args.edition)
    deferred = False
    while not stop.wait(2):
        try:
            current = source_signature(backend.args.edition)
            if current == signature:
                continue
            if not backend.stop():
                if not deferred:
                    emit("reload_deferred", reason="设备状态不允许退出，等待安全失能或断开后重试")
                    deferred = True
                continue
            backend.start()
            signature = current
            deferred = False
            emit("backend_reloaded", url=backend.session["url"])
        except Exception:
            emit("reload_failed", detail=traceback.format_exc())
            # 不在失败后反复启动进程；保留现场供使用者检查日志。
            return


def run(args):
    if os.name != "nt":
        raise RuntimeError("原生WebView2开发入口仅支持Windows")
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S-%f")
    folder = ROOT / "desktop/artifacts" / f"webview2-{args.edition}-{stamp}"
    folder.mkdir(parents=True)
    lock = InstanceLock(ROOT / "desktop/artifacts" / f"webview2-{args.edition}.lock")
    if not lock.acquire():
        print("同一版本的原生桌面开发窗口已在运行")
        return 0
    journal_lock = threading.Lock()

    def emit(event, **fields):
        with journal_lock, (folder / "events.jsonl").open("a", encoding="utf-8") as output:
            output.write(json.dumps({"at": datetime.now().astimezone().isoformat(), "event": event, **fields}, ensure_ascii=False) + "\n")

    backend = None
    frontend = None
    host = None
    kernel = job = None
    stopped = threading.Event()
    watcher = None
    try:
        sys.path.insert(0, str(ROS_SCRIPTS))
        from desktop.resources import cpu_limit
        from background_guard import snapshot, violations

        kernel, job = cpu_limit()
        initial = snapshot()
        reasons = violations(initial)
        emit("started", version=VERSION, cpu_hard_cap_percent=2, resources=initial, blockers=reasons)
        if reasons:
            raise RuntimeError("资源暂不足，未启动开发服务：" + "；".join(reasons))
        if args.frontend_port is None:
            preferred = EDITIONS[args.edition]["port"]
            with socket.socket() as probe:
                try:
                    probe.bind(("127.0.0.1", preferred))
                except PermissionError:
                    # Windows可能动态保留端口；仅默认端口允许自动改选。
                    with socket.socket() as available:
                        available.bind(("127.0.0.1", 0))
                        args.frontend_port = available.getsockname()[1]
                    emit("frontend_port_selected", preferred=preferred, actual=args.frontend_port)
                except OSError:
                    # 已有监听者交由原有服务身份核验处理，不占用或结束它。
                    pass
        if args.edition == "ros2" and not args.backend_url:
            raise RuntimeError("ROS版原生开发窗口需要--backend-url，不能静默启动模拟设备")
        if args.backend_url:
            DesktopConfig(args.edition, args.frontend_port, args.backend_url)
        backend = BackendService(args, folder, emit)
        backend.start()
        config = DesktopConfig(args.edition, args.frontend_port, backend.session["url"])
        frontend = FrontendService(config, folder, emit)
        metadata = frontend.ensure()
        executable = compile_host(ROOT / "desktop/artifacts/webview2-host/T3开发窗口.exe")
        profile = (args.verify_directory / "profile" if args.verify_directory else
                   ROOT / "desktop/artifacts" / f"webview2-profile-{args.edition}")
        command = [str(executable), "--url", config.url, "--profile", str(profile),
                   "--session", str(folder / "current-sidecar.json")]
        if args.verify_directory:
            command += ["--verify-directory", str(args.verify_directory.resolve())]
        if args.show:
            command.append("--show")
        if args.devtools:
            command.append("--devtools")
        with (folder / "host.stdout.log").open("ab") as stdout, (folder / "host.stderr.log").open("ab") as stderr:
            host = subprocess.Popen(command, cwd=ROOT, stdout=stdout, stderr=stderr,
                                    stdin=subprocess.DEVNULL)
        (folder / "session.json").write_text(json.dumps({"version": VERSION, "host_pid": host.pid, "sidecar_pid": backend.process.pid,
            "sidecar_url": backend.session["url"], "data_dir": str(backend.data_dir),
            "frontend": metadata}, ensure_ascii=False, indent=2), encoding="utf-8")
        if not args.no_reload:
            watcher = threading.Thread(target=watch_backend, args=(backend, stopped, emit), daemon=True)
            watcher.start()
        previous = snapshot()
        while host.poll() is None:
            if stopped.wait(5):
                break
            current = snapshot()
            elapsed = current["monotonic"] - previous["monotonic"]
            current["cpu_percent"] = max(0, current["cpu_seconds"] - previous["cpu_seconds"]) / elapsed / current["logical_cpus"] * 100
            emit("resources", snapshot=current)
            previous = current
        return host.returncode or 0
    except Exception:
        emit("failed", detail=traceback.format_exc())
        raise
    finally:
        stopped.set()
        if watcher:
            watcher.join(timeout=25)
        safe = backend is None or backend.stop()
        if safe and frontend:
            frontend.close()
        emit("finished", services_stopped=safe)
        if kernel and job:
            kernel.CloseHandle(job)
        lock.close()


if __name__ == "__main__":
    arguments = parse_args()
    try:
        raise SystemExit(run(arguments))
    except Exception as error:
        import ctypes

        if not arguments.verify_directory:
            ctypes.windll.user32.MessageBoxW(None, str(error) + "\n详情见desktop/artifacts最新日志。", "原生桌面开发启动失败", 16)
        raise
