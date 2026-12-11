"""隔离验证侧车、代理和退出保护，不连接任何设备。"""

from contextlib import contextmanager
import json
from pathlib import Path
import socket
import subprocess
import sys
import threading
import time
from types import SimpleNamespace
import unittest
from unittest.mock import patch
from urllib.request import ProxyHandler, Request, build_opener
from urllib.error import HTTPError

from fastapi import FastAPI, Request as ApiRequest, WebSocket
from fastapi.testclient import TestClient
import httpx
import uvicorn

from desktop import sidecar
from desktop.package import LIMIT, validate_size
from desktop.service import ROOT


FOLDER = ROOT / "desktop/artifacts" / f"sidecar-tests-{time.time_ns()}"


def arguments(simulation=True, edition="local", backend=None):
    directory = FOLDER / str(time.time_ns())
    return SimpleNamespace(data_dir=directory, ready_file=directory / "ready.json",
                           edition=edition, simulation=simulation, backend_url=backend)


def application(args=None):
    args = args or arguments()
    app = sidecar.create_app(args, "test-token", {"application": "t3-sidecar"}, lambda *a, **k: None)
    app.state.server = SimpleNamespace(should_exit=False)
    return app, args


class ShutdownTests(unittest.TestCase):
    def test_disconnected_serial_can_exit(self):
        self.assertTrue(sidecar.can_shutdown({"connected": False, "port_open": False}))

    def test_unknown_queue_cannot_exit(self):
        self.assertFalse(sidecar.can_shutdown({"connected": True, "enabled": False}))

    def test_active_teaching_waiting_or_review_blocks_exit(self):
        base = {"simulation": True}
        for extra in [{"active": True}, {"active_task_id": 3}, {"teaching": True},
                      {"operation": {"state": "waiting"}}, {"requires_review": True}]:
            with self.subTest(extra=extra):
                self.assertFalse(sidecar.can_shutdown({**base, **extra}))

    def test_idle_disabled_device_requires_empty_queue(self):
        base = {"connected": True, "enabled": False, "active": False, "teaching": False, "queue": 0}
        self.assertTrue(sidecar.can_shutdown(base))
        self.assertFalse(sidecar.can_shutdown({**base, "enabled": True}))
        self.assertFalse(sidecar.can_shutdown({**base, "queue": 1}))

    def test_completed_operation_does_not_block_exit(self):
        self.assertTrue(sidecar.can_shutdown({"connected": False, "port_open": False, "operation": {"state": "completed"}}))


class SidecarTests(unittest.TestCase):
    def test_only_explicit_development_origin_can_write(self):
        args = arguments(simulation=False)
        args.development = True
        args.development_origin = "http://127.0.0.1:5188"
        app, _ = application(args)
        with TestClient(app) as client:
            self.assertEqual(client.post("/api/programs", json={"name": "开发程序"}, headers={"origin": args.development_origin}).status_code, 201)
            self.assertEqual(client.post("/api/programs", json={"name": "拒绝外站"}, headers={"origin": "http://other.invalid"}).status_code, 403)
            self.assertEqual(client.post("/api/programs", json={"name": "拒绝其他端口"}, headers={"origin": "http://127.0.0.1:5189"}).status_code, 403)
            with client.websocket_connect("/ws/status", headers={"origin": args.development_origin}) as stream:
                self.assertFalse(stream.receive_json()["robot"]["connected"])

    def test_development_origin_is_not_enabled_in_release_or_for_remote_host(self):
        for development, origin in [(False, "http://127.0.0.1:5188"), (True, "http://other.invalid")]:
            args = arguments()
            args.development = development
            args.development_origin = origin
            with self.assertRaisesRegex(ValueError, "开发来源"):
                application(args)

    def test_development_does_not_require_static_build(self):
        args = arguments(simulation=False)
        args.development = True
        with patch("desktop.sidecar.frontend_path", side_effect=AssertionError("开发模式不读取dist")):
            app, _ = application(args)
            with TestClient(app) as client:
                self.assertTrue(client.get("/api/health").json()["ok"])
                self.assertEqual(client.get("/").status_code, 404)

    def test_local_serial_does_not_open_port_and_uses_isolated_database(self):
        app, args = application(arguments(simulation=False))
        with TestClient(app) as client:
            status = client.get("/api/status").json()
            self.assertFalse(status["connected"])
            self.assertFalse(status["port_open"])
            self.assertEqual(status["runtime"], "serial")
            self.assertEqual(app.state.store.path, args.data_dir / "teach.db")
            self.assertTrue(args.ready_file.is_file())
            result = client.post("/__desktop/shutdown", headers={"x-desktop-token": "test-token"})
            self.assertEqual(result.status_code, 200)

    def test_same_data_directory_cannot_be_owned_twice(self):
        args = arguments()
        first, _ = application(args)
        second, _ = application(args)
        with TestClient(first):
            with self.assertRaisesRegex(RuntimeError, "已运行"):
                with TestClient(second):
                    pass

    def test_static_page_and_api_share_origin(self):
        app, _ = application()
        with TestClient(app) as client:
            self.assertIn("text/html", client.get("/").headers["content-type"])
            self.assertTrue(client.get("/api/health").json()["ok"])
            with client.websocket_connect("/ws/status") as stream:
                self.assertTrue(stream.receive_json()["robot"]["simulation"])

    def test_session_token_and_origin_are_checked(self):
        app, _ = application()
        with TestClient(app) as client:
            self.assertEqual(client.get("/__desktop/health").status_code, 403)
            self.assertEqual(client.post("/__desktop/shutdown").status_code, 403)
            headers = {"origin": "http://other.invalid", "x-desktop-token": "test-token"}
            self.assertEqual(client.post("/__desktop/shutdown", headers=headers).status_code, 403)
            with self.assertRaises(Exception):
                with client.websocket_connect("/ws/status", headers={"origin": "http://other.invalid"}):
                    pass

    def test_busy_shutdown_is_rejected_and_idle_shutdown_drains_writes(self):
        app, _ = application()
        with TestClient(app) as client:
            headers = {"x-desktop-token": "test-token"}
            app.state.runtime.device.active = True
            self.assertEqual(client.post("/__desktop/shutdown", headers=headers).status_code, 409)
            self.assertFalse(app.state.server.should_exit)
            app.state.runtime.device.active = False
            self.assertEqual(client.post("/__desktop/shutdown", headers=headers).status_code, 200)
            self.assertTrue(app.state.server.should_exit)
            self.assertEqual(client.post("/api/programs", json={}).status_code, 503)

    def test_ros_requires_backend_and_does_not_fall_back(self):
        with self.assertRaisesRegex(ValueError, "ROS"):
            application(arguments(simulation=False, edition="ros2"))

    def test_backend_cannot_be_combined_with_simulation(self):
        with self.assertRaises(ValueError):
            application(arguments(backend="http://127.0.0.1:1"))

    def test_proxy_preserves_duplicate_query_body_and_error_code(self):
        seen = []

        def upstream(request):
            seen.append(request)
            return httpx.Response(422, json={"detail": "参数有误"})

        original = httpx.AsyncClient
        def factory(**kwargs):
            return original(transport=httpx.MockTransport(upstream), **kwargs)

        app, _ = application(arguments(simulation=False, edition="ros2", backend="http://127.0.0.1:1"))
        with patch("httpx.AsyncClient", side_effect=factory), TestClient(app) as client:
            response = client.post("/api/test?a=1&a=2", json={"value": 3})
            self.assertEqual(response.status_code, 422)
            self.assertEqual(seen[0].url.params.get_list("a"), ["1", "2"])
            self.assertEqual(json.loads(seen[0].content), {"value": 3})

    def test_unavailable_backend_reports_failure_without_fallback(self):
        def unavailable(request):
            raise httpx.ConnectError("offline", request=request)
        original = httpx.AsyncClient
        app, _ = application(arguments(simulation=False, backend="http://127.0.0.1:1"))
        with patch("httpx.AsyncClient", side_effect=lambda **kw: original(transport=httpx.MockTransport(unavailable), **kw)), TestClient(app) as client:
            self.assertEqual(client.get("/api/status").status_code, 503)

    def test_proxy_shutdown_does_not_close_external_backend(self):
        app, _ = application(arguments(simulation=False, backend="http://127.0.0.1:1"))
        with TestClient(app) as client:
            self.assertEqual(client.post("/__desktop/shutdown", headers={"x-desktop-token": "test-token"}).status_code, 200)

    def test_size_limit_counts_complete_file(self):
        FOLDER.mkdir(parents=True, exist_ok=True)
        path = FOLDER / "size-fixture.dat"
        with path.open("wb") as stream:
            stream.truncate(LIMIT + 1)
        result = validate_size(path)
        self.assertFalse(result["within_limit"])
        self.assertEqual(result["bytes"], LIMIT + 1)


class NetworkTests(unittest.TestCase):
    def test_real_loopback_proxy_http_websocket_and_shutdown(self):
        upstream = FastAPI()

        @upstream.get("/api/echo")
        def echo(request: ApiRequest):
            return {"values": request.query_params.getlist("a")}

        @upstream.websocket("/ws/echo")
        async def stream(ws: WebSocket):
            await ws.accept()
            await ws.send_text(await ws.receive_text())

        listener = socket.socket()
        listener.bind(("127.0.0.1", 0))
        listener.listen(16)
        backend = f"http://127.0.0.1:{listener.getsockname()[1]}"
        server = uvicorn.Server(uvicorn.Config(upstream, log_level="error", access_log=False))
        thread = threading.Thread(target=lambda: server.run(sockets=[listener]), daemon=True)
        thread.start()
        args = arguments(simulation=False, edition="ros2", backend=backend)
        args.data_dir.mkdir(parents=True)
        process = None
        opener = build_opener(ProxyHandler({}))
        try:
            for _ in range(100):
                if server.started:
                    break
                time.sleep(0.02)
            self.assertTrue(server.started, "软件桩未启动")
            with opener.open(backend + "/api/echo?a=0", timeout=3) as response:
                self.assertEqual(json.load(response)["values"], ["0"])
            command = [sys.executable, "-m", "desktop.sidecar", "--edition", "ros2", "--backend-url", backend,
                       "--data-dir", str(args.data_dir), "--ready-file", str(args.ready_file)]
            with (args.data_dir / "stdout.log").open("wb") as out, (args.data_dir / "stderr.log").open("wb") as err:
                process = subprocess.Popen(command, cwd=ROOT, stdout=out, stderr=err,
                                           stdin=subprocess.DEVNULL, creationflags=subprocess.CREATE_NO_WINDOW)
            deadline = time.monotonic() + 45
            session = None
            last_error = "未生成就绪文件"
            while time.monotonic() < deadline:
                self.assertIsNone(process.poll(), "侧车提前退出，请检查隔离目录stderr.log")
                try:
                    candidate = json.loads(args.ready_file.read_text(encoding="utf-8"))
                    health = Request(candidate["url"] + "/__desktop/health", headers={"x-desktop-token": candidate["token"]})
                    with opener.open(health, timeout=2) as response:
                        self.assertEqual(json.load(response)["application"], "t3-sidecar")
                    with opener.open(candidate["url"] + "/api/echo?a=1&a=2", timeout=1) as response:
                        self.assertEqual(json.load(response)["values"], ["1", "2"])
                    session = candidate
                    break
                except (OSError, ValueError) as error:
                    last_error = str(error)
                    if isinstance(error, HTTPError):
                        last_error += " " + error.read().decode("utf-8", errors="replace")
                    time.sleep(0.2)
            assert session is not None, f"侧车启动超时：{last_error}"
            from websockets.sync.client import connect
            with connect(session["url"].replace("http:", "ws:") + "/ws/echo", proxy=None) as ws:
                ws.send("侧车双向验证")
                self.assertEqual(ws.recv(timeout=5), "侧车双向验证")
            request = Request(session["url"] + "/__desktop/shutdown", data=b"",
                              headers={"x-desktop-token": session["token"]}, method="POST")
            with opener.open(request, timeout=5) as response:
                self.assertTrue(json.load(response)["accepted"])
            self.assertEqual(process.wait(timeout=15), 0)
            self.assertTrue(thread.is_alive(), "外部后端不应随代理退出")
        finally:
            if process and process.poll() is None:
                # 仅处理本测试创建且只代理软件桩的进程，不涉及设备控制进程。
                process.terminate()
                process.wait(timeout=10)
            server.should_exit = True
            thread.join(timeout=5)
            listener.close()


if __name__ == "__main__":
    unittest.main()
