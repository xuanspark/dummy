"""无头浏览器检查双版状态订阅，只连接独立软件模拟夹具。"""

import argparse
from datetime import datetime
import json
import os
from pathlib import Path
import socket
import subprocess
import time
import urllib.request

import psutil
from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[3]
SERVER_PYTHON = ROOT / "teach-studio" / ".venv" / "Scripts" / "python.exe"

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


def verify_edition(browser, edition, port, folder):
    backend = ROOT / ("host-pc" if edition == "local" else "teach-studio") / "backend"
    url = f"http://127.0.0.1:{port}"
    # 端口已被历史服务占用时拒绝混用，避免修改其他测试会话的数据库。
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", port))
    environment = os.environ.copy()
    environment["PYTHONIOENCODING"] = "utf-8"
    with (folder / f"{edition}-server.log").open("xb") as server_log:
        process = subprocess.Popen(
            [str(SERVER_PYTHON), "-m", "uvicorn", "tests.preview_app:create_preview_app", "--factory",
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
            page.wait_for_selector('[data-status-channel="live"]')
            if page.locator('[data-status-channel="live"]').inner_text() != "WebSocket已连接":
                raise AssertionError("页面未显示WebSocket通道")
            before = requests.count(url + "/api/status")
            page.wait_for_timeout(2200)
            if requests.count(url + "/api/status") != before:
                raise AssertionError("推送正常时仍在轮询状态")
            packet_count = page.evaluate("window.socketQa.packets")
            if packet_count < 3:
                raise AssertionError("页面未持续接收真实WebSocket消息")

            # 模拟消息静默：TCP连接仍存在，页面应检测失活并转HTTP。
            page.evaluate("window.socketQa.silent = true; window.socketQa.blocked = true")
            page.wait_for_selector('[data-status-channel="reconnecting"]')
            fallback_before = requests.count(url + "/api/status")
            page.wait_for_timeout(2200)
            if requests.count(url + "/api/status") <= fallback_before:
                raise AssertionError("断流后未启用HTTP兜底")
            page.evaluate("window.socketQa.silent = false; window.socketQa.blocked = false")
            page.wait_for_selector('[data-status-channel="live"]')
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
    parser = argparse.ArgumentParser(description="双版WebSocket无头页面验收")
    parser.add_argument("--folder", type=Path, required=True)
    args = parser.parse_args()
    args.folder.mkdir(parents=True, exist_ok=False)
    results = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True, args=["--disable-gpu", "--no-first-run"])
        try:
            for edition, port in (("local", 8137), ("ros2", 8136)):
                result = verify_edition(browser, edition, port, args.folder)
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
