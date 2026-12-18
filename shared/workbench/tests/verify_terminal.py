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

from verify_connection import QuietHandler, ROOT, check_resource_hold, launch_browser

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
        tx = terminal.locator('.terminal-entry:has(.terminal-entry-message[data-tone="tx"])')
        rx = terminal.locator('.terminal-entry:has(.terminal-entry-message[data-tone="rx"])')
        expect(page.locator(".toolbar-status-value").first).to_have_text("已连接")
        page.wait_for_timeout(1200)
        expect(tx).to_have_count(0)
        expect(rx).to_have_count(0)
        command = page.get_by_role("textbox", name="终端命令", exact=True)
        submit = page.locator('.terminal-panel-input button[type="submit"]')
        command.fill("#getspee")
        command.press("Tab")
        expect(command).to_have_value("#GETSPEED")
        submit.click()
        expect(tx).to_have_count(1)
        expect(rx).to_have_count(1)
        page.wait_for_timeout(1200)
        expect(tx).to_have_count(1)
        expect(rx).to_have_count(1)
        expect(terminal.get_by_text("设备已确认指令完成", exact=True)).to_have_count(1)
        expect(terminal).not_to_contain_text("T:100")
        expect(tx.first.locator(".terminal-entry-prefix")).to_have_text(">>>")
        expect(tx.first.locator(".terminal-entry-message")).to_have_text("#GETSPEED")
        expect(rx.first.locator(".terminal-entry-prefix")).to_have_text("<<<")
        expect(rx.first.locator(".terminal-entry-message")).to_have_text("GetSpeed OK SPEED:5")
        assert tx.first.get_attribute('title') == 'T:101 #GETSPEED'
        displayed = terminal.locator(".terminal-entry").all_text_contents()
        directions = terminal.locator('.terminal-entry-message:is([data-tone="tx"], [data-tone="rx"])').evaluate_all(
            "rows => rows.map(row => row.dataset.tone)")
        if directions != ["rx", "tx"]:
            raise AssertionError("终端未按时间倒序显示，较新的回复应排在发送记录之前")
        filters = page.get_by_label("日志筛选", exact=True)
        filters.select_option("tx")
        expect(rx).to_have_count(0)
        expect(tx).to_have_count(1)
        filters.select_option("rx")
        expect(rx).to_have_count(1)
        expect(tx).to_have_count(0)
        filters.select_option("all")
        command.fill("#GET")
        command.press("ArrowUp")
        expect(command).to_have_value("#GETSPEED")
        command.press("ArrowDown")
        expect(command).to_have_value("#GET")
        command.press("ArrowUp")
        submit.click()
        expect(tx).to_have_count(2)
        expect(rx).to_have_count(2)
        expect(tx.first).to_have_attribute("title", "T:102 #GETSPEED")
        # 同一接收方向可以承载明细、警告和错误，筛选仍按原始方向工作。
        add("rx", "R:102 J[1] OL angle=0.00", "operation")
        add("rx", "R:102 Online OK has_offline", "operation")
        add("rx", "R:102 Move Error: busy", "operation")
        expect(terminal.get_by_text("Move Error: busy", exact=True)).to_be_visible()
        colors = terminal.locator(".terminal-entry").evaluate_all("""rows => rows.map(row => [
          row.dataset.level,
          getComputedStyle(row.querySelector('.terminal-entry-prefix')).color,
          getComputedStyle(row.querySelector('.terminal-entry-message')).color
        ])""")
        palette = {level: message for level, prefix, message in colors}
        assert all(prefix == message for level, prefix, message in colors)
        assert set(palette) == {"tx", "rx", "success", "warning", "error", "system"}
        assert len(set(palette.values())) == len(palette)
        page.screenshot(path=str(folder / f"{edition}-terminal.png"))
        filters.select_option("error")
        expect(terminal.locator(".terminal-entry")).to_have_count(1)
        expect(terminal).to_contain_text("Move Error: busy")
        filters.select_option("all")
        page.get_by_role("button", name="清空终端").click()
        page.wait_for_timeout(1200)
        expect(terminal.locator(".terminal-entry")).to_have_count(0)
        command.fill("#GETSPEED")
        submit.click()
        expect(tx).to_have_count(1)
        expect(rx).to_have_count(1)
        assert tx.first.get_attribute('title') == 'T:103 #GETSPEED'
        if errors:
            raise AssertionError(f"页面脚本错误：{errors}")
        return {"edition": edition, "passed": True, "poll_hidden": True,
                "ordered_once": True, "clear_keeps_cursor": True, "same_command_retained": True,
                "success_notice_once": True, "history_draft_restored": True, "log_fetches": log_fetches,
                "displayed_before_clear": displayed, "palette": palette, "page_errors": errors}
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
        browser = launch_browser(playwright)
        try:
            for edition in ("host-pc", "teach-studio"):
                check_resource_hold(args.folder)
                results.append(verify(browser, edition, args.folder))
                (args.folder / "终端页面验收.json").write_text(json.dumps({
                    "at": datetime.now().astimezone().isoformat(), "results": results,
                }, ensure_ascii=False, indent=2), encoding="utf-8")
                print(json.dumps({"edition": edition, "passed": True}), flush=True)
        finally:
            browser.close()


if __name__ == "__main__":
    main()
