"""在隔离静态页面中检查双版连接控件，不访问设备或历史数据库。"""

import argparse
from datetime import datetime
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import sys
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "shared/device"))
from robot_link.catalog import command_catalog


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


def verify(browser, edition, folder):
    directory = ROOT / edition / "frontend" / "dist"
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=str(directory)))
    worker = Thread(target=server.serve_forever, daemon=True)
    worker.start()
    context = browser.new_context(viewport={"width": 1036, "height": 850}, service_workers="block")
    device_port = "COM3" if edition == "host-pc" else "/dev/pts/7"
    status = {
        "connected": True, "port_open": True, "simulation": False,
        "port": device_port, "baudrate": 57600, "state": "NORMAL",
        "enabled": False, "active": False, "queue": 0, "fault": "none",
        "nodes": [{"id": index, "online": True} for index in range(1, 8)],
    }
    calls = []
    sockets = []
    failures = {"connect": False, "scan": False}
    available_ports = []
    errors = []

    def push():
        for socket in sockets:
            socket.send(json.dumps({"type": "status", "robot": status, "task": None}))

    def socket_route(socket):
        sockets.append(socket)
        push()

    def respond(route):
        path = urlsplit(route.request.url).path
        code = 200
        if path == "/api/status":
            body = dict(status)
        elif path == "/api/health":
            body = {"ok": True, "runtime": "serial", "version": "页面隔离夹具"}
        elif path == "/api/device/ports":
            if failures["scan"]:
                failures["scan"] = False
                code, body = 503, {"detail": "扫描暂时失败"}
            else:
                body = {"ports": list(available_ports)}
        elif path == "/api/device/logs":
            body = {"cursor": 0, "entries": []}
        elif path == "/api/device/commands":
            body = command_catalog()
        elif path in ("/api/device/connect", "/api/device/disconnect"):
            calls.append({"path": path, "body": route.request.post_data_json})
            if path.endswith("/connect") and failures["connect"]:
                failures["connect"] = False
                code, body = 503, {"detail": "串口暂时被占用"}
            else:
                connected = path.endswith("/connect")
                if connected:
                    status.update(route.request.post_data_json)
                status.update(connected=connected, port_open=connected)
                body = {"status": dict(status), "message": "串口已连接" if connected else "串口已断开"}
                push()
        else:
            raise AssertionError(f"出现非预期接口：{path}")
        route.fulfill(status=code, json=body)

    try:
        context.route("**/api/**", respond)
        context.route_web_socket("**/ws/status", socket_route)
        page = context.new_page()
        page.on("pageerror", lambda error: errors.append(str(error)))
        context.new_cdp_session(page).send("Network.setCacheDisabled", {"cacheDisabled": True})
        page.goto(f"http://127.0.0.1:{server.server_port}")
        port = page.locator("#integrated-port")
        baud = page.get_by_role("combobox", name="波特率", exact=True)
        refresh = page.get_by_role("button", name="刷新串口", exact=True)
        toggle = page.locator(".connect-button")
        expect(port).to_have_value("")
        expect(port).to_have_attribute("placeholder", "未识别")
        expect(baud).to_have_value("57600")
        expect(toggle).to_have_text("断开连接")
        expect(refresh).to_be_enabled()

        toggle.click()
        expect(toggle).to_have_text("连接设备")
        expect(toggle).to_be_disabled()
        expect(port).to_have_value("")
        port.fill(device_port)
        expect(toggle).to_be_enabled()
        toggle.click()
        expect(toggle).to_have_text("断开连接")
        toggle.click()
        expect(port).to_be_enabled()

        failures["connect"] = True
        toggle.click()
        expect(page.get_by_role("alert")).to_contain_text("串口暂时被占用")
        expect(toggle).to_be_enabled()
        toggle.click()
        expect(toggle).to_have_text("断开连接")
        toggle.click()
        expect(toggle).to_have_text("连接设备")
        port.fill("COM9" if edition == "host-pc" else "/dev/pts/8")
        baud.fill("38400")
        failures["scan"] = True
        refresh.click()
        expect(page.get_by_role("alert")).to_contain_text("扫描暂时失败")
        expect(refresh).to_be_enabled()
        expect(port).to_have_value("COM9" if edition == "host-pc" else "/dev/pts/8")
        refresh.click()
        expect(port).to_have_value("")
        expect(port).to_have_attribute("placeholder", "未识别")
        expect(baud).to_have_value("38400")
        expect(toggle).to_be_disabled()
        page.screenshot(path=str(folder / f"{edition}-unrecognized.png"))
        available_ports.append({"device": device_port, "description": "重新识别的设备串口"})
        refresh.click()
        expect(port).to_have_value(device_port)
        expect(toggle).to_be_enabled()

        layouts = []
        for width in (1036, 780, 720):
            page.set_viewport_size({"width": width, "height": 850})
            layout = page.locator(".connection-bar").evaluate("""bar => {
                const rect = bar.getBoundingClientRect();
                return { width: innerWidth, client: bar.clientWidth, scroll: bar.scrollWidth,
                    childrenInside: [...bar.children].every(item => {
                        const box = item.getBoundingClientRect();
                        return box.left >= rect.left && box.right <= rect.right;
                    }) };
            }""")
            layouts.append(layout)
            if layout["scroll"] > layout["client"] + 1 or not layout["childrenInside"]:
                raise AssertionError(f"连接栏溢出：{layout}")
        page.set_viewport_size({"width": 1036, "height": 850})
        page.screenshot(path=str(folder / f"{edition}-connection.png"))
        if errors:
            raise AssertionError(f"页面脚本错误：{errors}")
        return {"edition": edition, "passed": True, "initial_port": device_port,
                "disconnect_reconnect": True, "retry": True, "empty_scan_unrecognized": True,
                "failed_scan_preserves_input": True, "rediscovery": True,
                "calls": calls, "layouts": layouts, "page_errors": errors}
    finally:
        context.close()
        server.shutdown()
        server.server_close()
        worker.join(timeout=3)


def main():
    parser = argparse.ArgumentParser(description="双版连接控件无头验收")
    parser.add_argument("--folder", type=Path, required=True)
    args = parser.parse_args()
    args.folder.mkdir(parents=True, exist_ok=False)
    results = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True, args=["--disable-gpu", "--no-first-run"])
        try:
            for edition in ("host-pc", "teach-studio"):
                results.append(verify(browser, edition, args.folder))
                (args.folder / "连接页面验收.json").write_text(json.dumps({
                    "at": datetime.now().astimezone().isoformat(), "results": results,
                }, ensure_ascii=False, indent=2), encoding="utf-8")
                print(json.dumps({"edition": edition, "passed": True}), flush=True)
        finally:
            browser.close()


if __name__ == "__main__":
    main()
