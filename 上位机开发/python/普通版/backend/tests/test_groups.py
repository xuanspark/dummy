"""八字段组的串口替身测试，不连接实机。"""

import pytest

from robot_link.device import SerialRobot, validate_command
from robot_link.groups import cartesian_command, group_command
from robot_link.teaching import parse_point


class GroupLink:
    error = None
    raw = 20
    supported = True
    mode = "EDIT"
    homed = True

    def __init__(self, *args):
        self.sent = []

    def close(self):
        pass

    def request(self, command, timeout=8, *, source="operation"):
        if command == "#GETJPOS":
            return {"lines": [f"GetJPos OK 0 0 90 0 0 0 H:0:{(self.raw + 174) / 1.94:.2f}"]}
        if command == "#STATUS":
            return {"lines": [
                "Status OK STATE:TEACHING HAND_CAL:1 CLOSED:20 OPENED:-174",
                f"FW:1.10.2 HAND_PAIR:2 TEACH_MODE:{self.mode} GROUP8:{int(self.supported)}",
                f"FAULT:none", f"ENABLED:1 HOMED:{int(self.homed)} ACTIVE:0 QUEUE:0",
                *(f"J[{i}] OL age=4ms angle=0" for i in range(1, 7)),
                "CAN_BUS CALLBACKS:2 TEC:0 REC:0 WARN:0 PASSIVE:0 OFFLINE:0",
                f"HD[7] OL age=5ms angle={self.raw}", "Status End"]}
        self.sent.append(command)
        return {"lines": self.reply(command)}


@pytest.fixture
def device(tmp_path):
    robot = SerialRobot(tmp_path, link_factory=GroupLink)
    robot.stop_event.set()
    robot.worker.join(1)
    robot.connect("memory")
    yield robot
    robot.close()


def test_old_controller_and_drag_block_before_motion(device):
    for supported, mode in [(False, "EDIT"), (True, "DRAG")]:
        device.link.supported, device.link.mode = supported, mode
        with pytest.raises(ValueError):
            device.execute_group("0,0,90,0,0,0,0,10")
    assert not device.link.sent


@pytest.mark.parametrize("row", [
    "171,0,90,0,0,0,0,10", "0,0,90,0,0,0,-1,10",
    "0,0,90,0,0,0,0,0", "0,0,90,0,0,0,0,nan", "0,0,90,0,0,0,0,10\n!START"])
def test_bad_group(row):
    with pytest.raises(ValueError):
        group_command(row)


def test_seven_field_group_is_valid():
    assert group_command("0,0,90,0,0,0,10") == "&0,0,90,0,0,0,10"


def test_group_motion_remains_allowed_at_rest_without_home_flag(device):
    device.link.homed = False
    device.link.reply = lambda cmd: ["Move OK STATE:TEACHING ACTION:0 H:0:100.00"]
    result = device.execute_group("0,0,90,0,0,0,0,10")
    assert result["hand_action_code"] == 0


def test_cartesian_keeps_seven_fields_only():
    assert cartesian_command("0,0,90,0,0,0,10") == "@0,0,90,0,0,0,10"
    with pytest.raises(ValueError, match="笛卡尔命令只支持七字段"):
        cartesian_command("0,0,90,0,0,0,1:50,10")


def test_percent_command_identity():
    for value in range(101):
        command = f"!HD_POS {value}"
        assert validate_command(command) == command


@pytest.mark.parametrize("field", ["H:-1", "H:1:NA", "H:0:NA", "HAND_VALID:0"])
def test_bad_hand_cannot_complete_or_record(device, field):
    with pytest.raises(ValueError):
        parse_point([f"TeachPoint OK 0 0 90 0 0 0 HAND:0 HAND_VALID:1 SEQ:3 MS:4 TEACH_MODE:DRAG ACTION:0 {field} SPEED:10"])
    device.link.reply = lambda cmd: [f"Move OK STATE:TEACHING ACTION:0 {field}"]
    with pytest.raises(ValueError):
        device.execute_group("0,0,90,0,0,0,0,10")


def test_five_groups_and_repeated_rows(device):
    rows = [f"0,0,90,0,0,0,{n},10" for n in (0, 1, 2, 1, 0, 0)]
    replies = iter(["0:100.00", "1:100.00", "0:100.00", "1:100.00", "0:100.00", "0:100.00"])
    device.link.reply = lambda cmd: [
        "Task Executing", "Move Accepted Q:1",
        f"Move OK STATE:TEACHING ACTION:{cmd.split(',')[6]} H:{next(replies)}"]
    results = [device.execute_group(row) for row in rows]
    assert device.link.sent == ["&" + row for row in rows]
    assert [r["empty_grip"] for r in results] == [False, False, True, False, False, False]


@pytest.mark.parametrize("field,opening", [("1:1", 1), ("0:1", 99), ("1:50", 50), ("0:100", 0), ("0:0", 100)])
def test_round_trip(field, opening):
    point = parse_point([f"TeachPoint OK 0 0 90 0 0 0 HAND:{opening} HAND_VALID:1 SEQ:3 MS:4 "
                         f"TEACH_MODE:EDIT ACTION:{field} H:{field}.00 SPEED:10"])
    assert group_command(",".join(map(str, point["group"]))).split(",")[6] == field


@pytest.mark.parametrize("field", ["2:0", "2:1", "2:100", "0:101", "1:-1", "0:", "0.1", "3"])
def test_no_ambiguous_action(field):
    with pytest.raises(ValueError):
        group_command(f"0,0,90,0,0,0,{field},10")


@pytest.mark.parametrize("action,raw", [("1:1", 18.06), ("0:1", -172.06)])
def test_percent_actual_position(device, action, raw):
    def reply(cmd):
        return [f"Move OK STATE:TEACHING ACTION:{action} H:{action}.00"]
    device.link.reply = reply
    device.link.raw = raw
    result = device.execute_group(f"0,0,90,0,0,0,{action},10")
    assert result["target_opening"] == (1 if action == "1:1" else 99)
    device.link.raw = -77
    with pytest.raises(ValueError, match="开度回读"):
        device.execute_group(f"0,0,90,0,0,0,{action},10")
