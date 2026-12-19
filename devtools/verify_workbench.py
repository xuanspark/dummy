"""分别通过各版真实服务和隔离的状态回放，验证已构建的工作台。"""

import argparse
import json
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def verify(folder, port, output, embedded):
    url = f"http://127.0.0.1:{port}"
    dist = (folder / "前端" / "dist").resolve()
    output.mkdir(exist_ok=True, parents=True)
    name = folder.parent.name + "-" + folder.name
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome", headless=True)
        for replay in [False, True]:
            page = browser.new_page(viewport={"width": 750, "height": 700}, service_workers="block")
            page.set_default_timeout(5500)
            failures = []
            sockets = []
            page.on("pageerror", lambda error: failures.append(str(error)))
            page.on("response", lambda response: failures.append(str(response.status) + " " + response.url)
                    if response.status >= 400 else None)

            def route(request):
                path = urlsplit(request.request.url).path
                if request.request.method != "GET" or not request.request.url.startswith(url + "/"):
                    failures.append("禁止请求：" + request.request.url)
                    return request.abort()
                if embedded or path.startswith("/api/"):
                    return request.continue_()
                file = (dist / (path[1:] or "index.html")).resolve()
                assert file.is_relative_to(dist) and file.is_file(), file
                return request.fulfill(path=file)

            page.route(url + "/**", route)
            page.on("console", lambda message: print(message.text[:180]) if message.type == "error" else None)
            if replay:
                page.route_web_socket("**/ws/status", lambda ws: sockets.append(ws))
            page.goto(url, wait_until="domcontentloaded")
            expect(page.locator(".workbench-shell")).to_be_visible()
            expect(page.locator(".test-node-item")).to_have_count(7)
            query = page.locator("button").filter(has_text="#STATUS")
            start = page.locator("button").filter(has_text="!START")
            home = page.locator("button").filter(has_text="!HOME")
            settings = page.locator("button").filter(has_text="#CMDMODE")
            if not replay:
                expect(page.locator(".test-node-status")).to_have_attribute("title", "WebSocket已连接")
                expect(home).to_be_disabled()
                assert page.locator(".workbench-shell").bounding_box()["height"] == 700
                limits = page.locator(".motion-command-field--limits")
                assert limits.locator("small").all_text_contents() == ["r/s²", "r/s", "A"]
                assert limits.locator("input").evaluate_all("els => els.map(e => e.max)") == ["1000", "30", "1.2"]
                page.locator("[name=limit-node]").select_option("3")
                expect(limits.locator("input").nth(2)).to_have_attribute("max", "2")
                page.get_by_role("button", name="示教控制", exact=True).click()
                page.locator(".teaching-program-create").click()
                expect(page.locator('[name=program-name]')).to_be_disabled()
                page.screenshot(path=output / (name + "-示教.png"))
            else:
                page.wait_for_timeout(350)
                assert sockets
                state = dict(connected=True, enabled=False, active=False, teaching=False, queue=0,
                             port="COM3", state="NORMAL", fault="none", teach_mode="OFF", log_session_id="qa",
                             hand_reference=True, hand_percent=0, joints_deg=[0, 0, 90, 0, 0, 0],
                             nodes=[dict(id=n+1, online=True, age_ms=10) for n in range(7)])

                def send(**patch):
                    state.update(patch)
                    sockets[-1].send(json.dumps(dict(type="status", robot=state, task=None)))

                send()
                for button in [start, settings, query]:
                    expect(button).to_be_enabled()
                expect(home).to_be_disabled()
                page.get_by_role("button", name="示教控制", exact=True).click()
                page.locator(".teaching-program-create").click()
                expect(page.locator('[name=program-name]')).to_be_enabled()
                expect(page.locator(".teaching-playback-button").last).to_be_disabled()
                page.get_by_role("button", name="运动控制", exact=True).click()
                send(enabled=True, hand_enabled=True)
                expect(home).to_be_enabled()
                expect(settings).to_be_enabled()
                expect(page.locator('input[type=range]:enabled')).to_have_count(7)
                page.screenshot(path=output / (name + "-使能回放.png"))
                send(state="EMERGENCY_STOP")
                expect(home).to_be_disabled()
                send(state="NORMAL", enabled=False)
                expect(home).to_be_disabled()
                send(connected=False)
                expect(start).to_be_disabled()
                expect(query).to_be_disabled()
            assert not failures, failures
            page.close()
        browser.close()
    print(name, "页面、订阅、示教、按钮状态验收通过")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    parser.add_argument("port", type=int)
    parser.add_argument("output", type=Path)
    parser.add_argument("--embedded", action="store_true")
    args = parser.parse_args()
    verify(args.folder, args.port, args.output, args.embedded)
