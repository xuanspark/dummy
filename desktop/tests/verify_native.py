"""在原生EXE内验收Vue渲染、代理、热更新与生命周期，不操作键鼠。"""

import argparse
from datetime import datetime
import json
from pathlib import Path
import socket
import sqlite3
import subprocess
import sys
import time

from desktop.service import DesktopConfig, ROOT, ROS_SCRIPTS, read_json
from desktop.webview2_dev import request_shutdown, wait_ready


def wait_until(callback, timeout=60):
    deadline = time.monotonic() + timeout
    last = None
    while time.monotonic() < deadline:
        try:
            value = callback()
            if value:
                return value
        except (OSError, ValueError, KeyError) as error:
            last = error
        time.sleep(0.3)
    raise TimeoutError(f"原生窗口验收超时：{last}")


def clear_test_database(directory):
    path = directory.resolve() / "teach.db"
    boundary = (ROOT / "desktop/artifacts/native-validation").resolve()
    if boundary not in path.parents:
        raise ValueError("只允许清理原生窗口验收数据库")
    if path.exists():
        with sqlite3.connect(path) as connection:
            tables = connection.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").fetchall()
            for (name,) in tables:
                connection.execute('DELETE FROM "' + name.replace('"', '""') + '"')


def main():
    parser = argparse.ArgumentParser(description="原生桌面隔离验收")
    parser.add_argument("--edition", choices=("local", "ros2"), default="local")
    args = parser.parse_args()
    sys.path.insert(0, str(ROS_SCRIPTS))
    from desktop.resources import cpu_limit
    from background_guard import snapshot, violations

    kernel, job = cpu_limit()
    before = snapshot()
    blockers = violations(before)
    if blockers:
        if kernel and job:
            kernel.CloseHandle(job)
        print(json.dumps({"blocked": True, "resources": before, "reasons": blockers}, ensure_ascii=True))
        return 2
    base = ROOT / "desktop/artifacts/native-validation"
    folder = base / f"{args.edition}-{datetime.now():%Y%m%d-%H%M%S-%f}"
    folder.mkdir(parents=True)
    data = base / f"{args.edition}-data"
    clear_test_database(data)
    result = {"edition": args.edition, "checks": {}, "errors": [], "resources_before": before}
    process = upstream = None
    session = upstream_session = None
    probe = ROOT / "desktop/tests/hmr-probe.css"
    original = probe.read_bytes()
    sequence = 0

    def command(action, script=""):
        nonlocal sequence
        sequence += 1
        value = {"id": str(sequence), "action": action, "script": script}
        path = folder / "command.json"
        temporary = folder / "command.pending"
        temporary.write_text(json.dumps(value), encoding="utf-8")
        temporary.replace(path)

        def response():
            if process is not None and process.poll() is not None:
                raise RuntimeError("原生开发启动器已退出，请检查launcher.log")
            if action != "close" and (folder / "error.txt").is_file():
                raise RuntimeError((folder / "error.txt").read_text(encoding="utf-8-sig"))
            row = json.loads((folder / "response.json").read_text(encoding="utf-8-sig"))
            return row if row.get("id") == str(sequence) else None

        row = wait_until(response)
        return json.loads(row["result"])

    def check(name, condition):
        result["checks"][name] = bool(condition)
        if not condition:
            raise AssertionError(name)

    try:
        with socket.socket() as available:
            available.bind(("127.0.0.1", 0))
            port = available.getsockname()[1]
        launch = [sys.executable, "-m", "desktop.webview2_dev", "--edition", args.edition,
                  "--frontend-port", str(port), "--data-dir", str(data), "--verify-directory", str(folder), "--show"]
        if args.edition == "ros2":
            upstream_data = base / "ros2-upstream-data"
            clear_test_database(upstream_data)
            upstream_ready = folder / "upstream-ready.json"
            with (folder / "upstream.log").open("wb") as stream:
                upstream = subprocess.Popen([sys.executable, "-m", "desktop.sidecar", "--simulation", "--data-dir", str(upstream_data),
                                             "--ready-file", str(upstream_ready)], cwd=ROOT, stdout=stream, stderr=stream,
                                            creationflags=subprocess.CREATE_NO_WINDOW)
            upstream_session = wait_ready(upstream_ready, upstream, timeout=90)
            launch += ["--backend-url", upstream_session["url"]]
            result["backend_scope"] = "显式软件模拟上游，仅验收ROS界面和代理，不代表ROS运行库或实机测试"
        with (folder / "launcher.log").open("wb") as stream:
            process = subprocess.Popen(launch, cwd=ROOT, stdout=stream, stderr=stream, creationflags=subprocess.CREATE_NO_WINDOW)
        def navigation_result():
            if process.poll() is not None:
                raise RuntimeError("原生开发启动失败：" + (folder / "launcher.log").read_text(encoding="utf-8", errors="replace"))
            return json.loads((folder / "navigation.json").read_text(encoding="utf-8-sig"))

        navigation = wait_until(navigation_result, timeout=120)
        check("native_navigation", navigation["success"])
        wait_until(lambda: command("evaluate", "!!document.querySelector('.integrated-shell')"))
        check("vue_rendered", True)
        display = command("display")
        page = command("evaluate", "({dpr:devicePixelRatio,width:innerWidth,height:innerHeight,scale:visualViewport.scale})")
        result["display"] = {"native": display, "page": page}
        check("per_monitor_v2", display["perMonitorV2"])
        check("page_zoom_default", display["zoom"] == 1 and page["scale"] == 1)
        check("page_pixel_ratio", abs(page["dpr"] - display["dpi"] / 96) < 0.02)
        check("physical_pixel_rendering", abs(page["width"] * page["dpr"] - display["browserWidth"]) <= 2)
        check("desktop_logical_width", page["width"] >= 1000)
        check("webview_fills_client", display["browserWidth"] == display["clientWidth"] and display["browserHeight"] == display["clientHeight"])
        layout = command("evaluate", "(() => { const box=document.querySelector('.integrated-shell').getBoundingClientRect(); return {x:box.x,y:box.y,width:box.width,height:box.height,viewportWidth:innerWidth,viewportHeight:innerHeight}; })()")
        result["layout"] = layout
        check("workbench_fills_viewport", abs(layout["x"]) < 1 and abs(layout["y"]) < 1 and abs(layout["width"] - layout["viewportWidth"]) < 1 and abs(layout["height"] - layout["viewportHeight"]) < 1)
        title = command("evaluate", "document.querySelector('.system-strip')?.textContent || ''")
        check("edition_label", ("ROS 2 版" if args.edition == "ros2" else "普通版") in title)
        check("health_proxy", read_json(f"http://127.0.0.1:{port}/api/health")["ok"])
        command("evaluate", "fetch('/api/programs',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'原生桌面验收',note:'隔离数据库软件验证',points:[]})}).then(async response=>window.__nativeWrite={status:response.status,body:await response.json()}).catch(error=>window.__nativeWrite={error:String(error)})")
        written = wait_until(lambda: command("evaluate", "window.__nativeWrite"))
        result["write_response"] = written
        check("same_origin_write", written.get("status") == 201 and written["body"]["name"] == "原生桌面验收")
        result["saved_program_id"] = written["body"]["id"]
        wait_until(lambda: command("evaluate", "document.querySelector('[data-status-channel]')?.dataset.statusChannel === 'live'"))
        check("websocket_live", True)
        metadata = read_json(f"http://127.0.0.1:{port}/__t3_desktop")
        result["frontend"] = metadata
        sessions = sorted((ROOT / "desktop/artifacts").glob(f"webview2-{args.edition}-*/session.json"), key=lambda path: path.stat().st_mtime)
        session = json.loads(sessions[-1].read_text(encoding="utf-8"))
        result["session"] = session
        check("separate_database", session["data_dir"] == str(data.resolve()))
        duplicate = subprocess.run(launch, cwd=ROOT, capture_output=True, timeout=20, creationflags=subprocess.CREATE_NO_WINDOW)
        check("single_instance", duplicate.returncode == 0)
        command("evaluate", "window.__nativeHmrMarker='preserved'; import(" + json.dumps("/@fs/" + probe.as_posix()) + ")")
        wait_until(lambda: command("evaluate", "getComputedStyle(document.documentElement).getPropertyValue('--t3-desktop-probe').trim()") == "baseline")
        # 专用探针只有英文CSS；不替换任何产品中文内容。
        probe.write_bytes(b":root {\n  --t3-desktop-probe: native_updated;\n}\n")
        wait_until(lambda: command("evaluate", "getComputedStyle(document.documentElement).getPropertyValue('--t3-desktop-probe').trim()") == "native_updated")
        check("hmr_updated", True)
        check("hmr_without_reload", command("evaluate", "window.__nativeHmrMarker") == "preserved")
        probe.write_bytes(original)
        wait_until(lambda: command("evaluate", "getComputedStyle(document.documentElement).getPropertyValue('--t3-desktop-probe').trim()") == "baseline")
        check("hmr_restored", True)
        command("reload")
        wait_until(lambda: command("evaluate", "!!document.querySelector('.integrated-shell') && !window.__nativeHmrMarker"))
        check("refresh", True)
        # 只改变源码时间戳，触发后端重载，不改写文件内容。
        import os

        watched = DesktopConfig(args.edition).backend_path / "app/config.py"
        os.utime(watched, None)

        def reloaded():
            events = (sessions[-1].parent / "events.jsonl").read_text(encoding="utf-8").splitlines()
            return any(json.loads(line)["event"] == "backend_reloaded" for line in events)

        wait_until(reloaded, timeout=90)
        check("backend_reload", read_json(f"http://127.0.0.1:{port}/api/health")["ok"])
        check("reload_keeps_frontend", read_json(f"http://127.0.0.1:{port}/__t3_desktop")["backend"] == metadata["backend"])
        wait_until(lambda: command("evaluate", "document.querySelector('[data-status-channel]')?.dataset.statusChannel === 'live'"))
        check("websocket_reconnect_after_reload", True)
        command("close")
        check("clean_exit", process.wait(timeout=35) == 0)
        try:
            with socket.create_connection(("127.0.0.1", port), timeout=1):
                stopped = False
        except OSError:
            stopped = True
        check("owned_frontend_stopped", stopped)
        try:
            read_json(session["sidecar_url"] + "/api/health", timeout=1)
            stopped = False
        except OSError:
            stopped = True
        check("owned_backend_stopped", stopped)
        if upstream:
            check("external_backend_retained", upstream.poll() is None and read_json(upstream_session["url"] + "/api/health")["ok"])
    except Exception:
        import traceback

        result["errors"].append(traceback.format_exc())
    finally:
        probe.write_bytes(original)
        if process and process.poll() is None:
            try:
                command("close")
                process.wait(timeout=35)
            except Exception as error:
                result["errors"].append("原生验收进程保留，请检查：" + str(error))
        if upstream_session:
            request_shutdown(upstream_session)
        if upstream:
            upstream.wait(timeout=20)
        result["resources_after"] = snapshot()
        result["passed"] = bool(result["checks"]) and all(result["checks"].values()) and not result["errors"]
        (folder / "result.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
        print(json.dumps({"folder": str(folder), "passed": result["passed"], "checks": result["checks"], "errors": result["errors"]}, ensure_ascii=True), flush=True)
        if kernel and job:
            kernel.CloseHandle(job)
    return 0 if result["passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
