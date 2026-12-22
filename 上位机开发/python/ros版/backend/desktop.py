"""单文件工作台：本地 HTTP 服务、原生 WebView2 窗口和独立数据目录。"""

import argparse
import asyncio
from contextlib import contextmanager
import json
import logging
import os
from pathlib import Path
import secrets
import socket
import sys
import threading
import time

import uvicorn

from desktop_backend import APP_VERSION, DATA_NAMESPACE, EDITION, TITLE, download_directory
from desktop_service import create_service


def data_directory(headless=False):
    fallback = (
        Path(os.environ.get("LOCALAPPDATA") or Path.home())
        / "T3"
        / DATA_NAMESPACE
        / f"v{APP_VERSION}"
    )
    override = os.environ.get("T3_DATA_DIR") if headless else None
    return Path(override or fallback).expanduser().resolve()


@contextmanager
def single_instance(directory):
    import msvcrt

    with (directory / "desktop.lock").open("a+b") as lock:
        if lock.tell() == 0:
            lock.write(b"0")
            lock.flush()
        lock.seek(0)
        try:
            msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
        except OSError as exc:
            raise RuntimeError("此数据目录已有工作台运行，请使用原窗口。") from exc
        yield


def message(detail):
    import ctypes

    ctypes.windll.user32.MessageBoxW(None, detail, TITLE, 0x30)


def request_server_shutdown(guard):
    server = getattr(guard.app.state, "server", None)
    if server is not None:
        server.should_exit = True


def show_window(origin, directory, guard, loop):
    import webview

    webview.settings["ALLOW_FILE_URLS"] = False
    webview.settings["ALLOW_DOWNLOADS"] = True
    webview.settings["DRAG_REGION_DIRECT_TARGET_ONLY"] = False
    window = webview.create_window(
        TITLE, origin, width=750, height=700, resizable=False,
        frameless=True, easy_drag=False, text_select=True, background_color="#E4EDF4",
    )

    def fit_client():
        # WinForms 的窗体大小包含系统标题栏；按当前屏幕缩放单独设置客户区。
        import ctypes
        from System.Drawing import Size

        form = window.native
        handle = ctypes.c_void_p(form.Handle.ToInt64())
        scale = (ctypes.windll.user32.GetDpiForWindow(handle) or form.DeviceDpi) / 96
        form.ClientSize = Size(round(750 * scale), round(700 * scale))
        form.MinimizeBox = True
        form.MaximizeBox = False

    def closing():
        try:
            result = asyncio.run_coroutine_threadsafe(guard.reserve_exit(), loop)
            try:
                if result.result(timeout=4):
                    request_server_shutdown(guard)
                    return True
            except TimeoutError:
                result.cancel()
        except Exception:
            logging.exception("退出检查失败")
        message("设备仍忙或状态待复核。请确认任务已结束，退出示教并失能后再关闭。")
        return False

    def minimize():
        current = window.get_current_url() or ""
        if current == origin or current.startswith(origin + "/"):
            window.minimize()

    def close():
        current = window.get_current_url() or ""
        if current == origin or current.startswith(origin + "/"):
            window.destroy()

    window.expose(minimize, close)
    window.events.before_show += fit_client
    window.events.closing += closing
    window.events.closed += lambda: request_server_shutdown(guard)
    webview.start(gui="edgechromium", private_mode=False, storage_path=str(directory / "profile"))


def run(directory, port, headless):
    with single_instance(directory), socket.socket() as listener:
        listener.bind(("127.0.0.1", port))
        listener.listen(128)
        origin = f"http://127.0.0.1:{listener.getsockname()[1]}"
        token = secrets.token_urlsafe(32)
        guard = create_service(directory, origin, token, headless=headless, export_directory=download_directory())
        server = uvicorn.Server(uvicorn.Config(
            guard, loop="asyncio", http="h11", ws="websockets-sansio", lifespan="on",
            interface="asgi3", proxy_headers=False, access_log=False, log_config=None,
        ))
        guard.app.state.server = server
        loop = asyncio.new_event_loop()

        def serve():
            asyncio.set_event_loop(loop)
            try:
                loop.run_until_complete(server.serve(sockets=[listener]))
            except BaseException:
                logging.exception("工作台服务异常")
            finally:
                loop.close()

        worker = threading.Thread(target=serve, name="desktop-server")
        worker.start()
        try:
            deadline = time.monotonic() + 30
            while not server.started:
                if not worker.is_alive() or time.monotonic() >= deadline:
                    raise RuntimeError("工作台服务未能启动，请查看数据目录的 desktop.log。")
                time.sleep(0.05)
            session = {"pid": os.getpid(), "edition": EDITION, "url": origin}
            if headless:
                session["token"] = token
            (directory / "ready.json").write_text(json.dumps(session), encoding="utf-8")
            if headless:
                worker.join()
            else:
                show_window(origin, directory, guard, loop)
        finally:
            server.should_exit = True
            worker.join()


def main():
    parser = argparse.ArgumentParser(description=TITLE)
    parser.add_argument("--headless", action="store_true", help="仅运行本机工作台服务")
    parser.add_argument("--port", type=int, default=0, help="本机端口，默认由系统分配")
    options = parser.parse_args()
    try:
        directory = data_directory(options.headless)
        directory.mkdir(parents=True, exist_ok=True)
        logging.basicConfig(filename=directory / "desktop.log", encoding="utf-8", level=logging.WARNING)
        if not 0 <= options.port <= 65535:
            raise ValueError("端口必须在 0～65535 之间")
        run(directory, options.port, options.headless)
    except Exception as exc:
        logging.exception("启动失败")
        if not options.headless:
            message(str(exc))
        elif sys.stderr:
            print(exc, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
