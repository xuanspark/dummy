"""从工作区只读载入 REF 代码，主机编译并运行 J7 离线回归。"""

from pathlib import Path
import subprocess


here = Path(__file__).resolve().parent
fw = here.parents[2] / "dummy/dummy-ref-core-fw"
robot = fw / "Robot/instances"
motor = fw / "Robot/actuators/ctrl_step"


def section(path, start, end=b"\n}"):
    # 只截取整个类或顶层函数，保留原字节和报错行号；没有唯一入口时直接失败。
    source = path.read_bytes()
    if source.count(start) != 1:
        raise ValueError(f"{path}: {start!r}")
    pos = source.index(start)
    line = source.count(b"\n", 0, pos) + 1
    last = source.index(end, pos) + len(end)
    return f'#line {line} "{path.as_posix()}"\n'.encode() + source[pos:last]


def main():
    parts = [b'#include "bench.hpp"']
    for name in (b"class StepHand :", b"class DummyRobot"):
        parts.append(section(robot / "dummy_robot.h", name, b"\n};"))
    functions = {
        "void": ("CaptureEmergencyHoldPose", "RequestEmergencyStopFromISR",
                 "CommandHandler::Resume", "MarkNodesEnabled"),
        "bool": ("CanTransmit", "SetHandEnable", "ReReferenceHandAtOpenLimit",
                 "RunHand", "WaitReady", "MotionReady"),
    }
    for kind, names in functions.items():
        for name in names:
            parts.append(section(robot / "dummy_robot.cpp", f"{kind} DummyRobot::{name}(".encode()))
    parts.append(section(fw / "UserApp/protocols/can_protocol.cpp", b"void OnCanMessage("))
    parts.append(b'#include "check.cpp"')
    binary = fw / "build/ref-hand-1115.exe"
    binary.parent.mkdir(exist_ok=True)
    includes = [here, here.parent / "can", robot, motor, fw / "Bsp/communication"]
    subprocess.run(["g++", "-std=c++17", "-O2", *[f"-I{p}" for p in includes],
                    motor / "ctrl_step.cpp", "-x", "c++", "-", "-o", binary],
                   input=b"\n".join(parts) + b"\n", check=True)
    subprocess.run([binary], check=True, timeout=10)


if __name__ == "__main__":
    main()
