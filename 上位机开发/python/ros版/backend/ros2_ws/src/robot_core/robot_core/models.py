"""点位使用角度制；发布标准关节消息时再转换为弧度。"""

from dataclasses import asdict, dataclass
import math


JOINT_LIMITS = ((-170, 170), (-75, 90), (35, 180), (-180, 180), (-100, 100), (-180, 180))
HOME_JOINTS = (0.0, 0.0, 90.0, 0.0, 0.0, 0.0)


def finite_number(value, name, minimum, maximum):
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValueError(f"{name}必须为数字")
    if not math.isfinite(value) or not minimum <= value <= maximum:
        raise ValueError(f"{name}必须在 {minimum}～{maximum} 之间")
    return float(value)


def integer(value, name, minimum, maximum):
    if type(value) is not int or not minimum <= value <= maximum:
        raise ValueError(f"{name}必须为 {minimum}～{maximum} 之间的整数")
    return value


@dataclass(frozen=True)
class Point:
    joints_deg: tuple
    hand_action: str = "none"
    hand_percent: float = 0.0
    speed: float = 5.0
    dwell_ms: int = 0
    time_ms: int = 0
    kind: str = "manual"
    note: str = ""

    def __post_init__(self):
        if len(self.joints_deg) != 6:
            raise ValueError("必须提供六个关节角度")
        values = tuple(
            finite_number(value, f"J{index + 1}", *JOINT_LIMITS[index])
            for index, value in enumerate(self.joints_deg)
        )
        object.__setattr__(self, "joints_deg", values)
        if self.hand_action not in ("none", "open", "close", "percent"):
            raise ValueError("手爪动作不受支持")
        finite_number(self.hand_percent, "手爪开度", 0, 100)
        finite_number(self.speed, "速度", 0, 100)
        if self.speed == 0:
            raise ValueError("速度必须大于零")
        integer(self.dwell_ms, "停留时间", 0, 3600000)
        integer(self.time_ms, "录制时间", 0, 4294967295)
        if self.kind not in ("manual", "edit"):
            raise ValueError("基础版仅支持手动点和编辑点")
        if not isinstance(self.note, str) or len(self.note) > 1000:
            raise ValueError("点位备注不能超过 1000 字")

    def validate(self):
        """重新执行点位校验，供运行时接收 Point 实例后调用。"""
        self.__post_init__()
        return self

    def to_dict(self):
        return asdict(self)


def validate_program(points, loops=1, speed_scale=1.0, start_index=0, program_speed=None):
    if not 1 <= len(points) <= 1000:
        raise ValueError("程序必须包含 1～1000 个点位")
    integer(loops, "循环次数", 1, 999)
    integer(start_index, "起始点下标", 0, len(points) - 1)
    finite_number(speed_scale, "速度倍率", 0.1, 3.0)


    if program_speed is not None:
        finite_number(program_speed, "程序速度", 0.1, 100.0)

def motion_command(point, speed_scale=1.0):
    finite_number(speed_scale, "速度倍率", 0.1, 3.0)
    values = (*point.joints_deg, min(100.0, point.speed * speed_scale))
    return "&" + ",".join(f"{value:.2f}" for value in values)
