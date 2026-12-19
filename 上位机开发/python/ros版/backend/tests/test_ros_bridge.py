"""真实 HTTP 服务与 ROS 桥接闭环测试，使用独立临时数据库。"""

import json
import socket
import threading
import time

import pytest

pytest.importorskip("rclpy", reason="缺少 ROS 2，不能验证实际桥接通信")

import httpx
import uvicorn
from rclpy.node import Node
from std_msgs.msg import String

from app.config import Settings
from app.main import create_app
from robot_interfaces.srv import ControlTask
from robot_nodes.common import await_future
from robot_nodes.fastapi_bridge import FastApiBridgeNode


def wait_for(predicate, timeout=8):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if predicate():
            return
        time.sleep(0.02)
    raise AssertionError("桥接链路未在时限内达到预期状态")


def test_bridge_status_and_task_control(tmp_path):
    app = create_app(Settings(tmp_path / "bridge.db", "ros2_embedded"))
    listener = socket.socket()
    listener.bind(("127.0.0.1", 0))
    base_url = f"http://127.0.0.1:{listener.getsockname()[1]}"
    server = uvicorn.Server(uvicorn.Config(app, log_level="warning", loop="asyncio", http="h11"))
    thread = threading.Thread(target=server.run, kwargs={"sockets": [listener]}, daemon=True)
    thread.start()
    bridge = observer = None
    try:
        wait_for(lambda: server.started or not thread.is_alive())
        assert server.started
        runtime = app.state.runtime
        bridge = FastApiBridgeNode(context=runtime.owned_context, base_url=base_url)
        observer = Node("bridge_test_observer", context=runtime.owned_context)
        health = []
        def receive_health(message: String):
            health.append(json.loads(message.data))
        observer.create_subscription(String, "/bridge/fastapi_health", receive_health, 10)
        control = observer.create_client(ControlTask, "/bridge/task_control")
        runtime.ros_executor.add_node(bridge)
        runtime.ros_executor.add_node(observer)
        with httpx.Client(base_url=base_url, timeout=5) as client:
            wait_for(lambda: client.get('/api/status').json().get("connected"))
            wait_for(lambda: any(item.get("runtime") == "ros2_embedded" and item.get("ok") for item in health))
            assert control.wait_for_service(timeout_sec=5)
            response = client.post('/api/motion', json={
                "joints_deg": [8, 0, 90, 0, 0, 0], "dwell_ms": 3000,
            })
            assert response.status_code == 202
            task_id = response.json()["task_id"]
            task_url = f'/api/tasks/{task_id}'
            wait_for(lambda: client.get(task_url).json()["state"] == "dwelling")
            paused = await_future(control.call_async(ControlTask.Request(task_id=task_id, command="pause")))
            assert paused.accepted
            wait_for(lambda: client.get(task_url).json()["state"] == "paused")
            canceled = await_future(control.call_async(ControlTask.Request(task_id=task_id, command="cancel")))
            assert canceled.accepted
            wait_for(lambda: client.get(task_url).json()["state"] == "canceled")
    finally:
        for node in (observer, bridge):
            if node is not None:
                app.state.runtime.ros_executor.remove_node(node)
                node.destroy_node()
        server.should_exit = True
        thread.join(timeout=20)
        listener.close()
        assert not thread.is_alive(), "HTTP 服务未正常关闭"
