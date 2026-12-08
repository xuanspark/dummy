"""Windows桌面开发入口；不自动连接设备，不管理后端进程。"""

import argparse
from datetime import datetime
import json
import logging
import os
from pathlib import Path
import sys
import threading

from desktop.service import DesktopConfig, EDITIONS, FrontendService, InstanceLock, ROOT


def parser():
    result = argparse.ArgumentParser(description="T3上位机桌面开发版，保留Vite热更新")
    result.add_argument("--edition", choices=EDITIONS, default="local")
    result.add_argument("--frontend-port", type=int)
    result.add_argument("--backend-url", default=os.environ.get("T3_BACKEND_URL"))
    result.add_argument("--show", action="store_true", help="立即显示窗口；默认最小化，避免打断工作")
    result.add_argument("--devtools", action="store_true", help="打开WebView2开发工具")
    return result


def run(args, verifier=None, hidden=False, output_folder=None):
    if sys.platform != "win32":
        raise RuntimeError("本轮桌面入口仅支持Windows与WebView2")
    config = DesktopConfig(args.edition, args.frontend_port, args.backend_url)
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S-%f")
    folder = Path(output_folder) if output_folder else ROOT / "desktop/artifacts" / f"{config.edition}-{stamp}"
    folder.mkdir(parents=True, exist_ok=True)
    journal = folder / "events.jsonl"
    write_lock = threading.Lock()

    def emit(event, **fields):
        with write_lock, journal.open("a", encoding="utf-8") as stream:
            stream.write(json.dumps({"at": datetime.now().astimezone().isoformat(), "event": event, **fields}, ensure_ascii=False) + "\n")

    lock = InstanceLock(ROOT / "desktop/artifacts" / f"{config.edition}.lock")
    if not lock.acquire():
        emit("already_running", edition=config.edition)
        return 0

    service = FrontendService(config, folder, emit)
    kernel = job = None
    stopped = threading.Event()
    monitor = None
    try:
        sys.path.insert(0, str(ROOT / "teach-studio/scripts"))
        from background_guard import cpu_job, snapshot, violations

        kernel, job = cpu_job()
        emit("started", edition=config.edition, pid=os.getpid(), cpu_hard_cap_percent=2,
             configuration={"frontend": config.url, "backend": config.backend, "minimized": not args.show})

        def observe():
            previous = snapshot()
            while not stopped.wait(5):
                current = snapshot()
                emit("resources", snapshot=current, reasons=violations(current, previous))
                previous = current

        monitor = threading.Thread(target=observe, daemon=True)
        monitor.start()
        metadata = service.ensure()
        (folder / "session.json").write_text(json.dumps({
            "pid": os.getpid(), "edition": config.edition, "frontend": config.url,
            "backend": metadata["backend"], "frontend_reused": service.reused,
            "owned_frontend_pid": service.process.pid if service.process else None,
        }, ensure_ascii=False, indent=2), encoding="utf-8")

        import webview
        from webview.menu import Menu, MenuAction

        logging.getLogger("pywebview").addHandler(logging.FileHandler(folder / "webview.log", encoding="utf-8"))
        webview.settings["ALLOW_DOWNLOADS"] = True
        webview.settings["ALLOW_FILE_URLS"] = False
        webview.settings["OPEN_DEVTOOLS_IN_DEBUG"] = args.devtools
        window = webview.create_window(
            f"T3机械臂控制台 · {EDITIONS[config.edition]['name']} · 开发热更新",
            config.url, width=1060, height=820, min_size=(760, 620),
            minimized=not args.show, hidden=hidden, background_color="#e4edf4", text_select=True,
        )
        if window is None:
            raise RuntimeError("桌面窗口创建失败")
        window.events.loaded += lambda: emit("page_loaded", url=window.get_current_url())
        window.events.closed += lambda: emit("window_closed", backend_retained=True)

        def refresh():
            window.evaluate_js("window.location.reload()")

        menu = [Menu("开发", [MenuAction("重新加载页面", refresh), MenuAction("关闭窗口", window.destroy)])]

        def ready():
            if verifier:
                verifier(window, service, folder, emit)

        webview.start(
            ready, gui="edgechromium", debug=args.devtools, private_mode=False,
            storage_path=str(ROOT / "desktop/artifacts" / f"profile-{config.edition}"), menu=menu,
        )
        return 0
    except Exception:
        logging.exception("桌面开发版启动失败，详情见运行日志")
        emit("failed", detail=__import__("traceback").format_exc())
        return 1
    finally:
        stopped.set()
        service.close()
        if monitor:
            monitor.join(timeout=2)
        if kernel and job:
            kernel.CloseHandle(job)
        lock.close()


def main():
    args = parser().parse_args()
    return run(args)


if __name__ == "__main__":
    raise SystemExit(main())
