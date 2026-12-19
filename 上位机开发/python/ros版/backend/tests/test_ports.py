from types import SimpleNamespace

from robot_link import device as device_module
from robot_link.device import SerialRobot


def test_ports_hide_unidentified_system_serial_ports(monkeypatch):
    monkeypatch.delenv("TEACH_SERIAL_PORT", raising=False)
    monkeypatch.setattr(device_module.list_ports, "comports", lambda: [
        SimpleNamespace(device="/dev/ttyS0", description="n/a"),
        SimpleNamespace(device="/dev/ttyACM0", description="REF 1.1 CDC Interface", vid=0x1209, pid=0x0D32),
    ])

    result = SerialRobot.ports()

    assert [item["device"] for item in result["ports"]] == ["/dev/ttyACM0"]
    assert result["ports"][0]["identified"] is True
    assert result["hidden_count"] == 1


def test_ports_include_configured_network_serial_target(monkeypatch):
    monkeypatch.setenv("TEACH_SERIAL_PORT", "/dev/pts/0")
    monkeypatch.setattr(device_module.list_ports, "comports", lambda: [
        SimpleNamespace(device="/dev/ttyS0", description="n/a"),
    ])

    result = SerialRobot.ports()

    assert [item["device"] for item in result["ports"]] == ["/dev/pts/0"]
    assert result["ports"][0]["configured"] is True
    assert result["ports"][0]["available"] is False
    assert result["hidden_count"] == 1
