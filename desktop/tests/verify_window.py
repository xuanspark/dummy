"""通过真实WebView2验证桌面页面、代理、热更新与退出；不连接机械臂。"""

import argparse
import base64
from datetime import datetime
import hashlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import socket
import struct
import threading
import time
from types import SimpleNamespace
from urllib.parse import urlsplit

from desktop.app import run
from desktop.service import ROOT, read_json


def main():
    parser = argparse.ArgumentParser(description="隐藏桌面窗口隔离验收")
    parser.add_argument("--edition", choices=["local", "ros2"], default="local")
    parser.add_argument("--port", type=int, default=5187)
    parser.add_argument("--hmr", action="store_true")
    args = parser.parse_args()
    folder = ROOT / "desktop/artifacts" / f"verify-{args.edition}-{datetime.now():%Y%m%d-%H%M%S}"
    folder.mkdir(parents=True, exist_ok=False)
    calls = []
    finished = threading.Event()
    result = {"edition": args.edition, "checks": {}, "errors": []}
    state = {
        "simulation": True, "connected": False, "port_open": False,
        "enabled": False, "state": "NORMAL", "fault": "none", "nodes": [],
        "joints_deg": [0, 0, 90, 0, 0, 0], "hand_percent": 0,
        "teaching": False, "active": False, "queue": 0,
    }

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_):
            pass

        def do_GET(self):
            calls.append({"method": "GET", "path": self.path})
            path = urlsplit(self.path).path
            if self.headers.get("Upgrade", "").lower() == "websocket":
                key = self.headers["Sec-WebSocket-Key"]
                accept = base64.b64encode(hashlib.sha1((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").encode()).digest()).decode()
                self.send_response(101)
                self.send_header("Upgrade", "websocket")
                self.send_header("Connection", "Upgrade")
                self.send_header("Sec-WebSocket-Accept", accept)
                self.end_headers()
                payload = json.dumps({"type": "status", "robot": state, "task": None}).encode()
                frame = bytes([0x81, 126]) + struct.pack("!H", len(payload)) + payload
                try:
                    while not finished.wait(0.3):
                        self.wfile.write(frame)
                        self.wfile.flush()
                except OSError:
                    pass
                self.close_connection = True
                return
            data = {"ok": True, "version": "desktop-isolated", "runtime": "local_simulation"}
            if path == "/api/status":
                data = state
            elif path == "/api/device/ports":
                data = {"ports": []}
            elif path == "/api/device/logs":
                data = {"entries": [], "cursor": 0}
            elif path == "/api/programs":
                data = []
            payload = json.dumps(data).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)

        def do_POST(self):
            calls.append({"method": "POST", "path": self.path})
            self.send_error(405)

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    server.daemon_threads = True
    threading.Thread(target=server.serve_forever, daemon=True).start()
    backend = f"http://127.0.0.1:{server.server_port}"
    launch = SimpleNamespace(edition=args.edition, frontend_port=args.port, backend_url=backend, show=False, devtools=False)

    def check(name, value):
        result["checks"][name] = bool(value)

    def verify(window, service, output, emit):
        try:
            if not window.events.loaded.wait(45):
                raise TimeoutError("WebView2页面加载超时")
            deadline = time.monotonic() + 20
            while time.monotonic() < deadline:
                snapshot = window.evaluate_js("({ready:!!document.querySelector('.integrated-shell'), channel:document.querySelector('[data-status-channel]')?.dataset.statusChannel, title:document.title, version:document.querySelector('.system-strip')?.textContent})")
                if snapshot and snapshot.get("ready") and snapshot.get("channel") == "live":
                    break
                time.sleep(0.2)
            check("nativeWindow", window.native is not None)
            check("pageRendered", snapshot.get("ready"))
            check("editionLabel", ("ROS 2 版" if args.edition == "ros2" else "普通版") in snapshot.get("version", ""))
            check("websocketLive", snapshot.get("channel") == "live")
            check("httpProxy", read_json(service.config.url + "/api/health")["version"] == "desktop-isolated")
            check("frontendOwned", not service.reused and service.process is not None)

            window.evaluate_js("window.__desktopMarker='preserved'; window.__desktopErrors=[]; window.addEventListener('error',e=>window.__desktopErrors.push(e.message));")
            if args.hmr:
                probe = (ROOT / "desktop/tests/hmr-probe.css").as_posix()
                script = "import(" + json.dumps("/@fs/" + probe) + ").then(()=>window.__desktopProbeReady=true)"
                window.evaluate_js(script)
                deadline = time.monotonic() + 10
                while time.monotonic() < deadline:
                    if window.evaluate_js("!!window.__desktopProbeReady"):
                        break
                    time.sleep(0.1)
                baseline = window.evaluate_js("getComputedStyle(document.documentElement).getPropertyValue('--t3-desktop-probe').trim()")
                check("hmrProbeLoaded", baseline == "baseline")
                (folder / "hmr-ready.json").write_text(json.dumps({"baseline": baseline}), encoding="utf-8")
                deadline = time.monotonic() + 120
                while time.monotonic() < deadline:
                    value = window.evaluate_js("getComputedStyle(document.documentElement).getPropertyValue('--t3-desktop-probe').trim()")
                    if value == "updated":
                        break
                    time.sleep(0.3)
                check("hmrUpdated", value == "updated")
                check("hmrNoReload", window.evaluate_js("window.__desktopMarker") == "preserved")
                (folder / "hmr-updated.json").write_text(json.dumps({"value": value}), encoding="utf-8")
                deadline = time.monotonic() + 60
                while time.monotonic() < deadline:
                    value = window.evaluate_js("getComputedStyle(document.documentElement).getPropertyValue('--t3-desktop-probe').trim()")
                    if value == "baseline":
                        break
                    time.sleep(0.3)
                check("hmrRestored", value == "baseline")
            result["errors"] = window.evaluate_js("window.__desktopErrors")
            check("readRequestsOnly", all(call["method"] == "GET" for call in calls))
            result["snapshot"] = snapshot
        except Exception as error:
            result["errors"].append(str(error))
        finally:
            result["requests"] = calls.copy()
            (folder / "result.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
            emit("verification_finished", result=result)
            window.destroy()

    try:
        code = run(launch, verifier=verify, hidden=True, output_folder=folder)
        check("backendSurvivesWindowClose", read_json(backend + "/api/health")["ok"])
        try:
            with socket.create_connection(("127.0.0.1", args.port), timeout=1):
                check("ownedFrontendStopped", False)
        except OSError:
            check("ownedFrontendStopped", True)
        result["exit_code"] = code
        result["passed"] = code == 0 and bool(result["checks"]) and all(result["checks"].values()) and not result["errors"]
        (folder / "result.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
        print(json.dumps({"folder": str(folder), "passed": result["passed"]}, ensure_ascii=True))
        return 0 if result["passed"] else 1
    finally:
        finished.set()
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    raise SystemExit(main())
