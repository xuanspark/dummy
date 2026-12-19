"""FastAPI 客户端的 HTTP 契约测试，不启动 ROS 2。"""

import json
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer

from robot_nodes.fastapi_client import FastApiClient


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        payload = {"ok": True, "runtime": "ros2"} if self.path == "/api/health" else {
            "connected": True,
            "joints_deg": [0, 0, 90, 0, 0, 0],
            "hand_percent": 0,
        }
        data = json.dumps(payload).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, format, *args):
        return


class TestFastApiClient(unittest.TestCase):
    def setUp(self):
        self.server = HTTPServer(("127.0.0.1", 0), Handler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.client = FastApiClient(f"http://127.0.0.1:{self.server.server_port}")

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=2)

    def test_health_and_status(self):
        self.assertEqual(self.client.health()["runtime"], "ros2")
        self.assertEqual(self.client.status()["joints_deg"][2], 90)
