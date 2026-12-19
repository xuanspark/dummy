"""无头浏览器检查双版状态订阅，只连接独立软件模拟夹具。"""

import argparse
from datetime import datetime
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import time
import urllib.request


ROOT = Path(__file__).resolve().parents[3]


def create_simulation():
    """只为本轮创建模拟数据库，避免写入正式版数据目录。"""
    from app.config import Settings
    from app.main import create_app

    database = Path(os.environ["T3_UI_SIMULATION_DATABASE"])
    if database.exists():
        raise RuntimeError("拒绝复用已有的模拟数据库")
    options = {"allow_test_runtime": True} if "allow_test_runtime" in Settings.__dataclass_fields__ else {}
    return create_app(Settings(database, "local_simulation", **options))


def simulation_environment(backend, database):
    environment = os.environ.copy()
    paths = [backend, ROOT / "shared/device", Path(__file__).resolve().parent]
    if backend.parent.name == "teach-studio":
        paths.append(ROOT / "teach-studio/ros2_ws/src/robot_core")
    environment.update(
        PYTHONPATH=os.pathsep.join(map(str, paths)),
        PYTHONIOENCODING="utf-8", PYTHONDONTWRITEBYTECODE="1",
        T3_UI_SIMULATION_DATABASE=str(database.resolve()),
    )
    candidates = (backend.parent / ".venv/Scripts/python.exe", Path(sys.executable),
                  ROOT / "teach-studio/.venv/Scripts/python.exe")
    for candidate in dict.fromkeys(candidates):
        if not candidate.is_file():
            continue
        try:
            probe = subprocess.run(
                [str(candidate), "-c", "import uvicorn, websockets, app.main"],
                cwd=backend, env=environment, capture_output=True, timeout=20,
                creationflags=subprocess.CREATE_NO_WINDOW,
            )
        except (OSError, subprocess.TimeoutExpired):
            continue
        if probe.returncode == 0:
            return str(candidate), environment
    raise RuntimeError("未找到可加载当前版后端及 WebSocket 依赖的 Python")

# 保留真实WebSocket连接，用开关验证断流、重连以及既有页面脚本的注入状态。
OBSERVER = """
(() => {
  const Native = window.WebSocket;
  window.socketQa = { sockets: [], blocked: false, silent: false, packets: 0 };
  window.WebSocket = class extends Native {
    constructor(...args) {
      if (window.socketQa.blocked) throw new Error('专项检查阻止重连');
      super(...args);
      window.socketQa.sockets.push(this);
    }
    set onmessage(handler) {
      super.onmessage = handler && ((event) => {
        if (window.socketQa.silent) return;
        const packet = JSON.parse(event.data);
        window.socketQa.packets++;
        if (window.workbenchQa?.override) {
          packet.robot = { ...packet.robot, ...window.workbenchQa.override };
        }
        handler({ data: JSON.stringify(packet) });
      });
    }
    get onmessage() { return super.onmessage; }
  };
})();
"""


def wait_server(process, url):
    deadline = time.monotonic() + 45
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError("模拟夹具提前退出，请查看服务日志")
        try:
            with urllib.request.urlopen(url + "/api/health", timeout=2) as response:
                health = json.load(response)
            if health["runtime"] != "local_simulation":
                raise RuntimeError("只允许软件模拟夹具")
            return health
        except (OSError, TimeoutError):
            time.sleep(0.25)
    raise RuntimeError("模拟夹具启动超时")


def verify_edition(browser, edition, folder):
    import psutil

    backend = ROOT / ("host-pc" if edition == "local" else "teach-studio") / "backend"
    python, environment = simulation_environment(backend, folder / f"{edition}-simulation.db")
    # 由系统选择本机空闲端口，验收脚本不复用开发服务。
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        port = probe.getsockname()[1]
    url = f"http://127.0.0.1:{port}"
    with (folder / f"{edition}-server.log").open("xb") as server_log:
        process = subprocess.Popen(
            [python, "-m", "uvicorn", "verify_websocket:create_simulation", "--factory",
             "--host", "127.0.0.1", "--port", str(port), "--workers", "1"],
            cwd=backend, env=environment, stdin=subprocess.DEVNULL,
            stdout=server_log, stderr=subprocess.STDOUT, creationflags=subprocess.CREATE_NO_WINDOW,
        )
        context = None
        try:
            health = wait_server(process, url)
            context = browser.new_context(viewport={"width": 1036, "height": 850}, service_workers="block")
            context.add_init_script(OBSERVER)
            page = context.new_page()
            page.set_default_timeout(45000)
            errors = []
            requests = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
            page.on("request", lambda request: requests.append(request.url))
            # 新上下文和禁用缓存只作用于本次无头浏览器。
            context.new_cdp_session(page).send("Network.setCacheDisabled", {"cacheDisabled": True})
            page.goto(url, wait_until="networkidle")
            live = '.test-node-status[title="WebSocket已连接"]'
            page.wait_for_selector(live)
            if "WebSocket已连接" in page.locator('.test-node-status').inner_text():
                raise AssertionError("页面仍显示已移除的WebSocket通道文字")
            before = requests.count(url + "/api/status")
            page.wait_for_timeout(2200)
            if requests.count(url + "/api/status") != before:
                raise AssertionError("推送正常时仍在轮询状态")
            packet_count = page.evaluate("window.socketQa.packets")
            if packet_count < 3:
                raise AssertionError("页面未持续接收真实WebSocket消息")

            # 模拟消息静默：TCP连接仍存在，页面应检测失活并转HTTP。
            page.evaluate("window.socketQa.silent = true; window.socketQa.blocked = true")
            page.wait_for_selector('.test-node-status[title*="WebSocket重连中"]')
            fallback_before = requests.count(url + "/api/status")
            page.wait_for_timeout(2200)
            if requests.count(url + "/api/status") <= fallback_before:
                raise AssertionError("断流后未启用HTTP兜底")
            page.evaluate("window.socketQa.silent = false; window.socketQa.blocked = false")
            page.wait_for_selector(live)
            reconnected_sockets = page.evaluate("window.socketQa.sockets.length")
            if reconnected_sockets < 2:
                raise AssertionError("未创建新的WebSocket连接")

            capture = page.evaluate((ROOT / "shared/workbench/tests/browser-capture.js").read_text(encoding="utf-8"))
            controls = page.evaluate((ROOT / "shared/workbench/tests/browser-controls.js").read_text(encoding="utf-8"))
            # 只检查脚本错误；专项主动断开连接时浏览器网络层可能报告关闭信息。
            unexpected = [error for error in errors if "WebSocket" not in error]
            if unexpected:
                raise AssertionError(f"页面错误：{unexpected}")
            return {
                "edition": edition, "version": health["version"], "runtime": health["runtime"],
                "port": port, "server_python": python,
                "websocket_live": True, "continuous_packets": packet_count,
                "no_periodic_status_http_when_live": True, "silent_stream_http_fallback": True,
                "reconnected_sockets": reconnected_sockets, "capture": capture, "controls": controls,
                "page_errors": unexpected, "browser_console_messages": errors,
            }
        finally:
            if context is not None:
                context.close()
            # 只结束本脚本启动的软件模拟服务，保留夹具数据库及日志。
            descendants = psutil.Process(process.pid).children(recursive=True) if process.poll() is None else []
            for child in reversed(descendants):
                try:
                    child.terminate()
                except psutil.NoSuchProcess:
                    pass
            if process.poll() is None:
                process.terminate()
            try:
                process.wait(timeout=15)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait(timeout=5)
            _, pending = psutil.wait_procs(descendants, timeout=5)
            for child in pending:
                try:
                    child.kill()
                except psutil.NoSuchProcess:
                    pass


def main():
    from playwright.sync_api import sync_playwright
    from verify_connection import check_resource_hold, launch_browser

    parser = argparse.ArgumentParser(description="双版WebSocket无头页面验收")
    parser.add_argument("--folder", type=Path, required=True)
    parser.add_argument("--edition", choices=("local", "ros2"), default=None)
    args = parser.parse_args()
    args.folder.mkdir(parents=True, exist_ok=False)
    results = []
    with sync_playwright() as playwright:
        browser = launch_browser(playwright)
        try:
            editions = (args.edition,) if args.edition else ("local", "ros2")
            for edition in editions:
                check_resource_hold(args.folder)
                result = verify_edition(browser, edition, args.folder)
                results.append(result)
                output = {"at": datetime.now().astimezone().isoformat(), "results": results}
                (args.folder / "页面验收结果.json").write_text(
                    json.dumps(output, ensure_ascii=False, indent=2), encoding="utf-8",
                )
                print(json.dumps({"edition": edition, "version": result["version"], "passed": True}), flush=True)
        finally:
            browser.close()


if __name__ == "__main__":
    main()
