"""在隔离静态页面中检查双版连接控件，不访问设备或历史数据库。"""

import argparse
from datetime import datetime
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from importlib import import_module
import json
from pathlib import Path
import sys
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import Error as PlaywrightError, expect, sync_playwright


ROOT = Path(__file__).resolve().parents[3]
PYTHON_ROOT = ROOT / "上位机开发" / "python"
EDITIONS = {"local": PYTHON_ROOT / "普通版", "ros2": PYTHON_ROOT / "ros版"}
sys.path.insert(0, str(ROOT))


def command_catalog(edition):
    # 两个后端的包名相同，按完整包路径分别加载，避免复用上一版的模块缓存。
    package = ".".join(EDITIONS[edition].relative_to(ROOT).parts)
    return import_module(f"{package}.后端.robot_link.catalog").command_catalog()


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


def launch_browser(playwright):
    # 优先使用当前 Playwright 的无头浏览器，缺失时复用已安装的系统浏览器。
    for channel in (None, "msedge", "chrome"):
        try:
            return playwright.chromium.launch(
                channel=channel, headless=True, args=["--disable-gpu", "--no-first-run"],
            )
        except PlaywrightError as error:
            if channel == "chrome" or not any(text in str(error) for text in ("doesn't exist", "is not found")):
                raise


def check_resource_hold(folder):
    if (folder.parent / "resource-hold.json").exists():
        raise RuntimeError("资源监护已要求暂停后续用例")


def verify(browser, edition, folder):
    directory = EDITIONS[edition] / "前端" / "dist"
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=str(directory)))
    worker = Thread(target=server.serve_forever, daemon=True)
    worker.start()
    context = browser.new_context(viewport={"width": 1036, "height": 850}, service_workers="block")
    device_port = "COM3" if edition == "local" else "/dev/ttyACM0"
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
    notices = {"mode": None, "scans": 0}

    def change_notice(mode):
        notices["mode"] = mode
        emergency = mode == "emergency"
        status.update(connected=emergency, port_open=emergency,
                      state="EMERGENCY_STOP" if emergency else "DISCONNECTED")
        return notices["scans"]

    def push():
        for socket in sockets:
            socket.send(json.dumps({"type": "status", "robot": status, "task": None}))

    def socket_route(socket):
        sockets.append(socket)
        push()

    def respond(route):
        path = urlsplit(route.request.url).path
        if notices["mode"] and route.request.method != "GET":
            raise AssertionError("通知验收禁止写入或发送设备指令")
        code = 200
        if path == "/api/status" and notices["mode"] == "offline":
            code, body = 503, {"detail": "模拟服务中断"}
        elif path == "/api/status":
            body = dict(status)
        elif path == "/api/health":
            body = {"ok": True, "runtime": "serial", "version": "页面隔离夹具"}
        elif path == "/api/device/ports":
            notices["scans"] += 1
            if notices["mode"] == "long":
                code, body = 503, {"detail": "异常详情" * 1000}
            elif failures["scan"]:
                failures["scan"] = False
                code, body = 503, {"detail": "扫描暂时失败"}
            else:
                body = {"ports": list(available_ports)}
        elif path == "/api/device/logs":
            body = {"cursor": 0, "entries": []}
        elif path == "/api/device/commands":
            body = command_catalog(edition)
        elif path == "/api/programs":
            body = []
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
        port = page.get_by_label("设备端口", exact=True)
        baud = page.get_by_role("combobox", name="波特率", exact=True)
        refresh = page.get_by_role("button", name="刷新端口", exact=True)
        toggle = page.locator(".toolbar-button--connect")
        terminal = page.get_by_role("log")
        expect(terminal).to_contain_text("未识别到端口")
        expect(port).to_have_value("")
        expect(port.locator("option")).to_have_text(["未识别"])
        expect(baud).to_have_value("57600")
        expect(toggle).to_contain_text("断开连接")
        expect(page.locator(".toolbar-status-value")).to_have_text(["已连接", "失能"])
        expect(refresh).to_be_enabled()

        toggle.click()
        expect(toggle).to_contain_text("连接设备")
        expect(page.locator(".toolbar-status-value")).to_have_text(["未连接", "离线"])
        expect(toggle).to_be_disabled()
        expect(port).to_have_value("")
        available_ports.extend([
            {"device": "COM9" if edition == "local" else "/dev/ttyUSB0", "description": "USB Serial"},
            {"device": device_port, "description": "REF 1.1 CDC Interface"},
        ])
        refresh.click()
        expect(port).to_have_value(device_port)
        expect(port.locator("option")).to_have_text(["COM3" if edition == "local" else "ACM0"])
        expect(toggle).to_be_enabled()
        toggle.click()
        expect(toggle).to_contain_text("断开连接")
        toggle.click()
        expect(port).to_be_enabled()

        failures["connect"] = True
        toggle.click()
        expect(terminal).to_contain_text("串口暂时被占用")
        expect(toggle).to_be_enabled()
        toggle.click()
        expect(toggle).to_contain_text("断开连接")
        toggle.click()
        expect(toggle).to_contain_text("连接设备")
        available_ports.clear()
        baud.select_option("38400")
        failures["scan"] = True
        refresh.click()
        expect(terminal).to_contain_text("扫描暂时失败")
        expect(refresh).to_be_enabled()
        expect(port).to_have_value(device_port)
        refresh.click()
        expect(port).to_have_value("")
        expect(port.locator("option")).to_have_text(["未识别"])
        expect(baud).to_have_value("38400")
        expect(toggle).to_be_disabled()
        page.screenshot(path=str(folder / f"{edition}-unrecognized.png"))
        available_ports.append({"device": device_port, "description": "重新识别的设备串口"})
        refresh.click()
        expect(port).to_have_value(device_port)
        expect(toggle).to_be_enabled()

        layouts = []
        for width in (1036, 780, 750):
            page.set_viewport_size({"width": width, "height": 850})
            layout = page.locator(".connection-toolbar").evaluate("""bar => {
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
        # 独立的只读通知检查只使用本地 HTTP 夹具，以便模拟服务完全离线。
        change_notice("normal")
        notices["scans"] = 0
        page.expose_function("setNoticeFixture", change_notice)
        page.add_init_script("window.WebSocket = undefined")
        page.reload()
        notice_checks = page.evaluate(Path(__file__).with_name("browser-notices.js").read_text(encoding="utf-8"))
        if errors:
            raise AssertionError(f"页面脚本错误：{errors}")
        return {"edition": edition, "passed": True, "initial_port": device_port,
                "disconnect_reconnect": True, "retry": True, "empty_scan_unrecognized": True,
                "failed_scan_preserves_selection": True, "rediscovery": True,
                "calls": calls, "layouts": layouts, "notices": notice_checks, "page_errors": errors}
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
        browser = launch_browser(playwright)
        try:
            for edition in EDITIONS:
                check_resource_hold(args.folder)
                results.append(verify(browser, edition, args.folder))
                (args.folder / "连接页面验收.json").write_text(json.dumps({
                    "at": datetime.now().astimezone().isoformat(), "results": results,
                }, ensure_ascii=False, indent=2), encoding="utf-8")
                print(json.dumps({"edition": edition, "passed": True}), flush=True)
        finally:
            browser.close()


if __name__ == "__main__":
    main()
