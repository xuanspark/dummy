"""使用独立模拟器核验 HOME 确认流程及模式切换。"""

import pytest
from robot_link.teaching import parse_point


def test_support_before_disable(client):
    robot = client.app.state.runtime.device
    route = "/api/teach/mode"
    drag = {"enabled": True, "mode": "DRAG"}
    assert client.post("/api/teach/prepare").json()["ready"]
    assert client.post(route, json=drag).status_code == 422
    assert client.post("/api/device/command", json={"command": "!TEACH_ON", "confirmed": True}).status_code == 422
    assert robot.enabled and not robot.commands
    robot.joints[0] = 0.51
    drag["supported_by_operator"] = True
    assert client.post(route, json=drag).status_code == 422
    assert client.post("/api/teach/prepare").status_code == 422
    assert client.post(route, json={"enabled": True, "mode": "EDIT"}).status_code == 422
    assert robot.enabled and not robot.commands
    robot.joints[0] = 0.3
    assert client.post(route, json=drag).json()["enabled"] is False
    origin = client.post("/api/teach/origin").json()
    assert origin["joints_deg"][0] == 0 and origin["measured_joints_deg"][0] == 0.3
    assert origin["hand_percent"] == 0
    robot.hand_percent = None
    assert client.post("/api/teach/origin").status_code == 422
    robot.hand_percent = 30
    robot.joints[0] = 3
    assert client.get("/api/teach/point").json()["sample_seq"] > origin["sample_seq"]
    assert client.post(route, json={"enabled": True, "mode": "EDIT"}).json()["enabled"]
    assert client.post(route, json={"enabled": False}).json()["teach_mode"] == "OFF"
    assert robot.joints[0] == 3 and robot.commands == ["!TEACH_DRAG", "!TEACH_EDIT", "!TEACH_OFF"]


def test_point_protocol():
    frame = "TeachPoint OK 0 0 90 0 0 0 HAND:0 HAND_VALID:1 SEQ:1 MS:90 TEACH_MODE:DRAG ACTION:0 H:0:100.00 SPEED:10"
    assert parse_point([frame])["hand_percent"] == 0
    with pytest.raises(ValueError):
        parse_point(["TeachPoint Error: hand_feedback_invalid"])
    with pytest.raises(ValueError):
        parse_point([frame.replace("90", "nan", 1)])
