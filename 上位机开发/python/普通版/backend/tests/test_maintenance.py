"""用内存帧覆盖维护协议、异常回执及重启会话边界，不连接设备。"""

import pytest

from robot_link.device import SerialRobot, validate_command


class MaintenanceLink:
    error = None

    def __init__(self, *args):
        self.commands = []
        self.replies = {}
        self.status = [
            "Status OK STATE:NORMAL HAND_CAL:1 CLOSED:0 OPENED:-200",
            "FW:1.11.4 HAND_PAIR:2 TEACH_MODE:OFF RGB_ENABLED:1 RGB_MODE:11",
            "FAULT:none", "ENABLED:0 HOMED:0 ACTIVE:0 QUEUE:0",
            *(f"J[{n}] OL age=4ms angle=0" for n in range(1, 7)),
            "HD[7] OL age=4ms angle=0", "Status End",
        ]

    def request(self, command, **kwargs):
        self.commands.append(command)
        if command == "#GETJPOS":
            lines = ["GetJPos OK 0 -75 180 0 0 0 HAND_VALID:0 HAND_REASON:reference_required"]
        elif command == "#STATUS":
            lines = self.status
        else:
            lines = self.replies[command]
        return {"command": command, "id": len(self.commands), "lines": lines}

    def close(self):
        pass


@pytest.fixture
def device(tmp_path):
    robot = SerialRobot(tmp_path, link_factory=MaintenanceLink)
    robot.stop_event.set()
    robot.worker.join(1)
    robot.connect("memory")
    yield robot
    robot.close()


@pytest.mark.parametrize("command", [
    "#ONLINE +2", "#GETLIMIT 1e0", "#GETPID 3.0", "#SETLIMIT 2.0 ACC 1",
    "#SETPID 2 KP 1e1", "#SETPID 2 1 2 3 +4", "#SETPID 2 KP 2147483648",
    "#OFFSET_J 1_0", "#REBOOT 0.0", "!HD_POS 2.0", "#CMDMODE +2",
    "!RGB_MODE 1e1", "!RGB_CUSTOM 0 10 1.0", "!RGB_CUSTOM -0 0 0",
])
def test_non_wire_unsigned_rejected_before_send(device, command):
    before = list(device.link.commands)
    with pytest.raises(ValueError):
        device.command(command)
    assert device.link.commands == before


@pytest.mark.parametrize("command", [
    "#SETLIMIT 1 ACC 1.953125e-5", "#SETLIMIT 1 2.2 0 0.001",
    "#SETLIMIT 1 100 30 2", "#SETLIMIT 3 CURRENT 2", "#SETLIMIT 4 CURRENT 1.2",
    "#SETLIMIT 7 100 30 1.2", "#SETPID 7 5000 5000 5000 5000", "#SETPID 1 KV 5000",
    "!HD_I 1.2", "#REBOOT 0", "!RGB_MODE 00",
])
def test_valid_decimal_and_unsigned_fields(command):
    assert validate_command(command) == command


@pytest.mark.parametrize("command", [
    "#SETLIMIT 1 ACC 1001", "#SETLIMIT 2 10 30.1 1", "#SETLIMIT 3 CURRENT 2.001",
    "#SETLIMIT 4 10 30 1.201", "#SETLIMIT 7 CURRENT 2", "#SETPID 2 1 2 3 5001", "!HD_I 1.21",
    "#SETPID 1 KP 5001", "#SETPID 2 KI 5001", "#SETPID 3 KD 5001", "#SETPID 7 KV 5001",
])
def test_parameter_limit_rejected_before_send(device, command):
    before = list(device.link.commands)
    with pytest.raises(ValueError):
        device.command(command)
    assert device.link.commands == before


def test_online_all_uses_firmware_no_argument_query(device):
    device.link.replies["#ONLINE"] = ["Online OK all_online", "Online End"]
    assert device.command("#ONLINE all")["command"] == "#ONLINE"


@pytest.mark.parametrize("command,lines", [
    ("#GETPID 7", ["J7 OL KP:1 KI:0 KD:9", "GetPid OK STATE:NORMAL"]),
    ("#GETPID 7 KV", ["J7 OL KP:1", "GetPid OK STATE:NORMAL"]),
    ("#GETPID 7 KP", ["J7 OL KP:1 KP:2", "GetPid OK STATE:NORMAL"]),
    ("#GETPID 7 KP", ["J7 OL KP:1", "Other OK"]),
    ("#GETLIMIT 1 ACC", ["GetLimit Begin STATE:NORMAL", "LIMIT NODE:1 ACC:3.00", "GetLimit End"]),
    ("#GETLIMIT 1", ["GetLimit Begin STATE:NORMAL", "LIMIT NODE:1 SPEED:1.00/1.00 CURRENT:1.00/1.00", "GetLimit End"]),
    ("#GETLIMIT 1 ACC", ["GetLimit Begin STATE:NORMAL", "LIMIT NODE:1 ACC:nan/1.00", "GetLimit End"]),
])
def test_partial_reply_never_reports_success_and_keeps_raw_lines(device, command, lines):
    device.link.replies[command] = lines
    with pytest.raises(ValueError) as rejected:
        device.command(command)
    assert "；".join(lines) in str(rejected.value)
    assert not device.snapshot()["requires_review"]


def test_complete_parameter_and_applied_values(device):
    all_pid = [f"J{node} OL KP:61 KI:0 KD:1 KV:3" for node in range(1, 8)]
    device.link.replies["#GETPID all"] = [*all_pid, "GetPid OK STATE:NORMAL"]
    device.link.replies["#GETPID 7 KP"] = ["J7 OL KP:61", "GetPid OK STATE:NORMAL"]
    # 旧配置即使高于新的写入上限，也应原样展示。
    device.link.replies["#GETPID 4 KV"] = ["J4 OL KP:1 KI:2 KD:3 KV:6800", "GetPid OK STATE:NORMAL"]
    device.link.replies["#GETLIMIT 7 CURRENT"] = [
        "GetLimit Begin STATE:NORMAL", "LIMIT NODE:7 CURRENT:2.00/2.00", "GetLimit End",
    ]
    device.link.replies["#GETLIMIT 1 ACC"] = [
        "GetLimit Begin STATE:NORMAL", "LIMIT NODE:1 ACC:4.00/1.00", "GetLimit End",
    ]
    for command, lines in device.link.replies.items():
        assert device.command(command)["lines"] == lines


@pytest.mark.parametrize("command,field,changed", [
    ("#REBOOT", "ENABLED:0", "ENABLED:1"), ("#SETLIMIT 2 SPEED 3", "ACTIVE:0", "ACTIVE:1"),
    ("#SETPID 1 KI 2", "QUEUE:0", "QUEUE:1"), ("#CMDMODE 1", "FAULT:none", "FAULT:drive"),
    ("!HD_I 0.3", "TEACH_MODE:OFF", "TEACH_MODE:DRAG"), ("#OFFSET_J 1", "STATE:NORMAL", "STATE:TEACHING"),
    ("!RGB_OFF", "J[1] OL", "J[1] NL"), ("!RGB_MODE 0", "age=4ms", "age=251ms"),
])
def test_maintenance_rechecks_feedback_before_any_write(device, command, field, changed):
    device.link.status = [line.replace(field, changed) for line in device.link.status]
    with pytest.raises(ValueError, match="维护操作"):
        device.command(command)
    assert device.link.commands == ["#GETJPOS", "#STATUS"] * 2


@pytest.mark.parametrize("command,mode,enabled", [
    ("!RGB_OFF", 11, False), ("!RGB_ON", 11, True),
    ("!RGB_MODE 0", 0, True), ("!RGB_CUSTOM 20 40 60", 8, True),
])
def test_rgb_readback_confirms_mode_or_switch(device, command, mode, enabled):
    device.link.status[1] = f"HAND_PAIR:2 TEACH_MODE:OFF RGB_ENABLED:{int(enabled)} RGB_MODE:{mode}"
    device.link.replies[command] = [f"{command.split()[0][1:]} OK"]
    result = device.command(command)
    assert result["rgb_enabled"] is enabled and result["rgb_mode"] == mode
    assert device.snapshot()["rgb_enabled"] is enabled
    assert device.snapshot()["rgb_mode"] == mode


@pytest.mark.parametrize("command", ["!RGB_MODE 0", "!RGB_OFF", "!RGB_CUSTOM 0 0 0"])
def test_rgb_ack_does_not_replace_readback(device, command):
    device.link.replies[command] = ["RGB OK"]
    with pytest.raises(ValueError, match="回读"):
        device.command(command)
    assert device.snapshot()["requires_review"]
    assert device.link.commands.count(command) == 1


@pytest.mark.parametrize("command", ["#REBOOT", "#REBOOT 0"])
def test_controller_reboot_preserves_reply_and_requires_new_session(device, command):
    ack = "Reboot OK"
    device.link.replies[command] = [ack]
    result = device.command(command)
    assert result["lines"] == [ack] and result["requires_reconnect"] and result["auto_reconnect"] and not result["verified"]
    status = device.snapshot()
    assert status["port_open"] and not status["connected"] and status["requires_review"]
    assert status["operation"]["state"] == "unverified"
    with pytest.raises(ConnectionError):
        device.refresh()
    with pytest.raises(ConnectionError):
        device.command("#STATUS")
    assert device.link.commands[-1] == command
    device.disconnect()
    device.connect("memory")
    assert not device.snapshot()["requires_review"] and device.snapshot()["connected"]
    assert device.link.commands == ["#GETJPOS", "#STATUS"]


def test_offset_all_requires_automatic_reconnect(device):
    device.link.replies["#OFFSET_J all"] = ["OffsetJ OK all saved"]
    result = device.command("#OFFSET_J all")
    assert result["lines"] == ["OffsetJ OK all saved"]
    assert result["requires_reconnect"] and result["auto_reconnect"]
    assert not result["verified"]
    status = device.snapshot()
    assert status["port_open"] and not status["connected"] and status["requires_review"]


def test_node_reboot_is_acknowledged_not_verified(device):
    device.link.replies["#REBOOT 7"] = ["Reboot OK"]
    result = device.command("#REBOOT 7")
    assert not result["requires_reconnect"] and not result["auto_reconnect"] and not result["verified"]
    assert device.link.commands[-1] == "#REBOOT 7"
    assert device.refresh()["connected"]
