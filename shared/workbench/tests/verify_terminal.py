"""隔离验证两版终端排序、轮询隐藏与去重，不访问真实设备。"""

import argparse
from datetime import datetime, timedelta, timezone
from functools import partial
from http.server import ThreadingHTTPServer
import json
from pathlib import Path
import sys
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

from verify_connection import QuietHandler, ROOT

sys.path.insert(0, str(ROOT / 'shared/device'))
from robot_link.catalog import command_catalog


def verify(browser, edition, folder):
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(
        QuietHandler, directory=str(ROOT / edition / "frontend" / "dist")))
    worker = Thread(target=server.serve_forever, daemon=True)
    worker.start()
    context = browser.new_context(viewport={"width": 1036, "height": 850}, service_workers="block")
    status = {
        "connected": True, "port_open": True, "simulation": False,
        "port": "COM3" if edition == "host-pc" else "/dev/pts/7",
        "baudrate": 115200, "state": "NORMAL", "fault": "none",
        "enabled": False, "active": False, "queue": 0,
        "log_session_id": "terminal-fixture",
    }
    entries = []
    errors = []
    calls = []
    log_fetches = 0
    sockets = []
    start = datetime.now(timezone.utc) - timedelta(seconds=1)

    def add(direction, text, source):
        seq = len(entries) + 1
        entries.append({"seq": seq, "direction": direction, "text": text, "source": source,
                        "transaction_id": int(text.split(':')[1].split()[0]),
                        "at": (start + timedelta(milliseconds=seq)).isoformat(timespec="milliseconds")})

    add("tx", "T:100 #STATUS", "poll")
    add("rx", "R:100 Status OK", "poll")

    def respond(route):
        nonlocal log_fetches
        path = urlsplit(route.request.url).path
        if path == "/api/status":
            body = status
        elif path == "/api/health":
            body = {"ok": True, "runtime": "serial", "version": "终端隔离夹具"}
        elif path == "/api/device/ports":
            body = {"ports": []}
        elif path == "/api/device/commands":
            body = command_catalog()
        elif path == "/api/device/logs":
            log_fetches += 1
            # 每批日志同时维持状态心跳，避免夹具静默制造无关的过期提示。
            for socket in sockets:
                socket.send(json.dumps({"type": "status", "robot": status, "task": None}))
            # 故意重复并倒序返回完整批次，验证页面不会重放已接受事件。
            body = {"session_id": "terminal-fixture", "cursor": len(entries), "entries": list(reversed(entries))}
        elif path == "/api/device/command":
            command = route.request.post_data_json["command"]
            if command != "#GETSPEED":
                raise AssertionError("页面检查只允许指定的只读查询")
            calls.append(command)
            identifier = 100 + len(calls)
            add("tx", f"T:{identifier} #GETSPEED", "operation")
            add("rx", f"R:{identifier} GetSpeed OK SPEED:5", "operation")
            body = {"message": "设备已确认指令完成"}
        else:
            raise AssertionError(f"非预期接口：{path}")
        route.fulfill(json=body)

    try:
        context.route("**/api/**", respond)
        def attach(socket):
            sockets.append(socket)
            socket.send(json.dumps({"type": "status", "robot": status, "task": None}))

        context.route_web_socket("**/ws/status", attach)
        page = context.new_page()
        page.set_default_timeout(20000)
        page.on("pageerror", lambda error: errors.append(str(error)))
        context.new_cdp_session(page).send("Network.setCacheDisabled", {"cacheDisabled": True})
        page.goto(f"http://127.0.0.1:{server.server_port}")
        terminal = page.get_by_role("log")
        tx = terminal.locator(".log-line.tx")
        rx = terminal.locator(".log-line.rx")
        expect(page.locator(".connection-status b")).to_have_text("已连接")
        page.wait_for_timeout(1200)
        expect(tx).to_have_count(0)
        expect(rx).to_have_count(0)
        command = page.get_by_role("textbox", name="终端命令", exact=True)
        command.fill("#getspee")
        command.press("Tab")
        expect(command).to_have_value("#GETSPEED")
        page.get_by_role("button", name="发送", exact=True).click()
        expect(tx).to_have_count(1)
        expect(rx).to_have_count(1)
        page.wait_for_timeout(1200)
        expect(tx).to_have_count(1)
        expect(rx).to_have_count(1)
        expect(terminal).not_to_contain_text("设备已确认指令完成")
        expect(terminal).not_to_contain_text("T:100")
        expect(tx.first).to_contain_text(">>>#GETSPEED")
        expect(rx.first).to_contain_text("<<<GetSpeed OK")
        assert tx.first.get_attribute('title') == 'T:101 #GETSPEED'
        displayed = terminal.locator(".log-line").all_text_contents()
        directions = terminal.locator(".log-line.tx, .log-line.rx").evaluate_all(
            "rows => rows.map(row => row.classList.contains('tx') ? 'tx' : 'rx')")
        if directions != ["tx", "rx"]:
            raise AssertionError("接收记录错误排在发送记录之前")
        page.locator('.terminal-tools').get_by_role('button', name='发送', exact=True).click()
        expect(rx).to_have_count(0)
        expect(tx).to_have_count(1)
        page.locator('.terminal-tools').get_by_role('button', name='全部', exact=True).click()
        page.get_by_role('button', name='跟随回显', exact=True).click()
        expect(page.get_by_role('button', name='暂停滚动', exact=True)).to_have_attribute('aria-pressed', 'false')
        page.get_by_role('button', name='暂停滚动', exact=True).click()
        command.fill("#GETSPEED")
        page.get_by_role("button", name="发送", exact=True).click()
        expect(tx).to_have_count(2)
        expect(rx).to_have_count(2)
        page.screenshot(path=str(folder / f"{edition}-terminal.png"))
        page.get_by_role("button", name="清空", exact=True).click()
        page.wait_for_timeout(1200)
        expect(terminal.locator(".log-line")).to_have_count(0)
        command.fill("#GETSPEED")
        page.get_by_role("button", name="发送", exact=True).click()
        expect(tx).to_have_count(1)
        expect(rx).to_have_count(1)
        assert tx.first.get_attribute('title') == 'T:103 #GETSPEED'
        if errors:
            raise AssertionError(f"页面脚本错误：{errors}")
        return {"edition": edition, "passed": True, "poll_hidden": True,
                "ordered_once": True, "clear_keeps_cursor": True, "same_command_retained": True,
                "redundant_success_hidden": True, "log_fetches": log_fetches,
                "displayed_before_clear": displayed, "page_errors": errors}
    except Exception:
        (folder / f"{edition}-failure.json").write_text(json.dumps({
            "calls": calls, "log_fetches": log_fetches, "errors": errors,
            "entries": entries, "displayed": page.get_by_role("log").inner_text(),
        }, ensure_ascii=False, indent=2), encoding="utf-8")
        raise
    finally:
        context.close()
        server.shutdown()
        server.server_close()
        worker.join(timeout=3)


def main():
    parser = argparse.ArgumentParser(description="双版终端无头验收")
    parser.add_argument("--folder", type=Path, required=True)
    args = parser.parse_args()
    sys.path.insert(0, str(ROOT / 'teach-studio/scripts'))
    sys.path.insert(0, str(ROOT))
    from background_guard import snapshot, violations
    from desktop.resources import cpu_limit
    job = cpu_limit()
    blockers = violations(snapshot())
    if blockers:
        raise RuntimeError('资源检查未通过：' + '；'.join(blockers))
    args.folder.mkdir(parents=True, exist_ok=False)
    results = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True, args=["--disable-gpu", "--no-first-run"])
        try:
            for edition in ("host-pc", "teach-studio"):
                results.append(verify(browser, edition, args.folder))
                (args.folder / "终端页面验收.json").write_text(json.dumps({
                    "at": datetime.now().astimezone().isoformat(), "results": results,
                }, ensure_ascii=False, indent=2), encoding="utf-8")
                print(json.dumps({"edition": edition, "passed": True}), flush=True)
        finally:
            browser.close()


if __name__ == "__main__":
    main()
