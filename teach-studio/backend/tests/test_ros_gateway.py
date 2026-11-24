"""有 ROS 2 环境时验证三节点内嵌启动和实际 Action 网关。"""

import time

import pytest

pytest.importorskip("rclpy", reason="本机未安装 ROS 2，不能执行节点集成测试")

from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


def test_embedded_ros_gateway(tmp_path):
    with TestClient(create_app(Settings(tmp_path / "ros.db", "ros2_embedded"))) as client:
        deadline = time.monotonic() + 8
        while time.monotonic() < deadline:
            if client.get('/api/status').json()["connected"]:
                break
            time.sleep(0.05)
        assert client.get('/api/status').json()["connected"]
        assert client.get('/api/health').json()["runtime"] == "ros2_embedded"
        runtime = client.app.state.runtime
        assert {"robot_driver", "task_manager", "web_gateway"}.issubset(set(runtime.get_node_names()))
        assert client.post('/api/teach/mode', json={"enabled": True}).json()["teaching"] is True
        assert client.post('/api/teach/mode', json={"enabled": False}).json()["teaching"] is False
        response = client.post('/api/motion', json={"joints_deg": [10, 0, 90, 0, 0, 0]})
        assert response.status_code == 202
        task_id = response.json()["task_id"]
        deadline = time.monotonic() + 8
        while time.monotonic() < deadline:
            task = client.get(f'/api/tasks/{task_id}').json()
            if task["state"] == "succeeded":
                break
            time.sleep(0.05)
        assert task["state"] == "succeeded"
        assert task["runtime"] == "ros2_embedded"
