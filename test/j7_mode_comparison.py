"""J7失能、电流闭合、位置闭合三组对照；默认只预览，不连接设备。"""

import argparse
from datetime import datetime
import json
import math
from pathlib import Path
import re
import time

from live_session import Session
from paper_trial import HOME, JOINT_LIMITS, REST


VERSION = "1.0.0"
DEFAULT_POINTS = [HOME[:], [2, 2, 92, 2, 2, 2], HOME[:]]
GROUPS = [("disabled", "手爪失能", 0),
          ("current", "HD_C电流闭合", 3),
          ("position", "HD_POS位置闭合", 1)]


def signed(value):
    return value - 0x100000000 if value & 0x80000000 else value


def parse_samples(text):
    """兼容原始单行日志及PowerShell跨行输出，忽略尚未写完的最后一帧。"""
    text = text.lstrip("\ufeff")
    result = []
    pattern = re.compile(r"(?m)^T (\d+) TICK (.*?) WD (.*?) ERR (.*?) ESR (.*?) ADC (.*?) CTRL (.*?)(?=^T |^ERR |^shutdown|\Z)", re.S | re.M)
    for match in pattern.finditer(text):
        try:
            fields = [re.sub(r"[\r\n]", "", item).split() for item in match.groups()[1:]]
            tick, wd, errors, esr, adc, ctrl = [[int(v, 16) for v in field] for field in fields]
            if [len(x) for x in (tick, wd, errors, esr, adc, ctrl)] != [1, 2, 6, 1, 2, 26]:
                continue
            if ctrl[0] != 0x2000163c or ctrl[2] != 0x20001618:
                continue
            mode = ctrl[1]
            result.append(dict(sample_ms=int(match.group(1)), tick=tick[0],
                               frame_tick=wd[1], latch=(wd[0] >> 16) & 1,
                               errors=errors[1], last_error=errors[2], esr=esr[0],
                               request_mode=mode & 255, running_mode=(mode >> 8) & 255,
                               state=(mode >> 16) & 255, stalled=(mode >> 24) & 255,
                               position_steps=signed(ctrl[5]), output_current_ma=signed(ctrl[12]),
                               target_current_ma=signed(ctrl[15]), soft_current_ma=signed(ctrl[19])))
        except ValueError:
            continue
    return result


class Sampler:
    def __init__(self, path):
        self.path = path
        self.last_sample = None
        self.last_advanced = time.monotonic()

    def latest(self):
        with self.path.open("rb") as source:
            prefix = source.read(2)
            source.seek(0, 2)
            length = source.tell()
            offset = max(0, length - 65536)
            if prefix == b"\xff\xfe":
                offset -= offset % 2
            source.seek(offset)
            data = source.read()
        text = data.decode("utf-16-le" if prefix == b"\xff\xfe" else "utf-8-sig", errors="replace")
        rows = parse_samples(text)
        if not rows:
            raise RuntimeError("ST-Link日志没有可解析的v3控制器样本，请核对采样脚本及固件地址")
        sample = rows[-1]
        if sample["sample_ms"] != self.last_sample:
            self.last_sample = sample["sample_ms"]
            self.last_advanced = time.monotonic()
        if time.time() - self.path.stat().st_mtime > 5 or time.monotonic() - self.last_advanced > 5:
            raise RuntimeError("ST-Link采样已停止更新，无法核验手爪模式，停止测试")
        if sample["latch"]:
            raise RuntimeError("ST-Link读到J7安全锁存，停止测试")
        return sample


def validate_status(lines, idle=False):
    if not any("STATE:NORMAL" in line for line in lines):
        raise RuntimeError("设备不在普通状态；不会自动解除急停或续跑旧任务")
    if not any("FAULT:none NODE:0" in line for line in lines):
        raise RuntimeError("设备故障或反馈不完整，停止测试")
    if idle and not any("ACTIVE:0 QUEUE:0" in line for line in lines):
        raise RuntimeError("设备仍有旧任务或排队指令，不能开始测试")
    offline = [line for line in lines if re.match(r"(?:J\[\d\]|HD\[7\]) NL", line)]
    if offline or len([line for line in lines if re.match(r"(?:J\[\d\]|HD\[7\]) OL", line)]) != 7:
        raise RuntimeError("节点离线或状态不完整：" + "；".join(offline))


class Comparison:
    def __init__(self, session, sampler, folder, timeout=90):
        self.session = session
        self.sampler = sampler
        self.timeout = timeout
        self.group = "preflight"
        self.expected_mode = None
        self.events = (folder / "分组事件.jsonl").open("x", encoding="utf-8", buffering=1)
        self.started = time.monotonic()
        self.modified = False

    def log(self, event, **values):
        record = dict(timestamp=datetime.now().astimezone().isoformat(),
                      elapsed_s=time.monotonic() - self.started, group=self.group,
                      event=event, **values)
        self.events.write(json.dumps(record, ensure_ascii=False) + "\n")
        if event != "snapshot":
            print(f"{record['timestamp']} {self.group} {event}", flush=True)

    def query(self, command):
        request = self.session.send(command)
        terminal = self.session.wait(request, 5)
        if " Error:" in terminal or " Replaced " in terminal:
            raise RuntimeError(terminal)
        return list(self.session.items[request]["lines"])

    def snapshot(self, idle=False, mode=None):
        lines = self.query("#STATUS")
        sample = self.sampler.latest()
        self.log("snapshot", status=lines, stlink=sample)
        validate_status(lines, idle)
        expected = self.expected_mode if mode is None else mode
        if expected is not None:
            if sample["running_mode"] != expected or sample["request_mode"] != expected:
                raise RuntimeError(f"J7实际模式与本组不符：期望{expected}，实读{sample}")
            if expected == 0 and abs(sample["output_current_ma"]) > 10:
                raise RuntimeError("J7失能组输出电流指令未归零，不能开始对照")
        return lines, sample

    def action(self, command, mode=None):
        self.snapshot(idle=True)
        self.log("command_start", command=command)
        self.modified = True
        request = self.session.send(command)
        start = time.monotonic()
        next_poll = start
        while True:
            terminal = self.session.terminal(request)
            if terminal is not None:
                terminal = self.session.wait(request, 1)
                if " Error:" in terminal or " Replaced " in terminal:
                    raise RuntimeError(terminal)
                self.log("command_complete", command=command, request=request,
                         duration_s=time.monotonic() - start, terminal=terminal)
                self.snapshot(idle=True, mode=mode)
                return
            if time.monotonic() - start > self.timeout:
                raise TimeoutError(f"动作{command}未在{self.timeout}秒内返回终态")
            if time.monotonic() >= next_poll:
                self.snapshot()
                next_poll = time.monotonic() + 0.5
            time.sleep(0.02)

    def observe(self, seconds):
        deadline = time.monotonic() + seconds
        while time.monotonic() < deadline:
            self.snapshot(idle=True)
            time.sleep(min(0.5, max(0, deadline - time.monotonic())))

    def check_pose(self, target):
        lines = self.query("#GETJPOS")
        values = [float(value) for value in lines[-1].split()[2:8]]
        if len(values) != 6 or any(not math.isfinite(v) for v in values):
            raise RuntimeError("六轴反馈不完整")
        error = max(abs(a - b) for a, b in zip(values, target))
        self.log("pose_feedback", target=target, actual=values, max_error_deg=error)
        if error > 0.5:
            raise RuntimeError("六轴目标与反馈偏差超过0.5度")

    def run(self, points, speed, gap, settle):
        lines, _ = self.snapshot(idle=True)
        self.log("preflight", tool_version=VERSION, points=points, speed=speed,
                 gap_s=gap, settle_s=settle, stlink_log=str(self.sampler.path.resolve()))
        if any("ENABLED:0" in line for line in lines):
            self.action("!START")
        self.action("!HOME")
        self.check_pose(HOME)
        for index, (key, label, mode) in enumerate(GROUPS):
            self.group = key
            self.expected_mode = None
            self.log("group_setup", label=label)
            self.check_pose(HOME)
            if key == "disabled":
                self.action("!HD_DIS")
            else:
                self.action("!HD_EN")
                self.action("!HD_O")
                self.action("!HD_C" if key == "current" else "!HD_POS 0")
            # 等新采样确认实际模式；旧日志不能当成本组模式证据。
            previous = self.sampler.latest()["sample_ms"]
            deadline = time.monotonic() + 5
            while self.sampler.latest()["sample_ms"] <= previous:
                if time.monotonic() > deadline:
                    raise RuntimeError("等待ST-Link新样本超时")
                time.sleep(0.05)
            self.expected_mode = mode
            self.observe(settle)
            _, before = self.snapshot(idle=True)
            self.log("group_motion_start", stlink=before)
            for point_index, point in enumerate(points, 1):
                self.log("point_start", point_index=point_index, target=point)
                self.action("&" + ",".join(f"{v:g}" for v in point) + f",{speed:g}")
                self.check_pose(point)
            self.check_pose(HOME)
            _, after = self.snapshot(idle=True)
            self.log("group_motion_complete", stlink=after,
                     can_error_delta=(after["errors"] - before["errors"]) & 0xffffffff)
            if index < len(GROUPS) - 1:
                self.log("group_gap_start", seconds=gap)
                self.observe(gap)
                self.log("group_gap_complete")
        self.expected_mode = None
        self.group = "cleanup"
        self.action("!CLOSE")
        lines, _ = self.snapshot(idle=True)
        self.check_pose(REST)
        if not any("ENABLED:0 HOMED:0 ACTIVE:0 QUEUE:0" in line for line in lines):
            raise RuntimeError("收尾后未确认整机失能")
        self.log("completed", conclusion="三组动作执行完成；根因需结合模式、电流及CAN原始采样判定")

    def abort(self, error):
        self.log("aborted", error=str(error), automatic_resume=False)
        if self.modified:
            try:
                self.query("!STOP")
                self.log("stop_sent", cleanup_completed=False)
            except Exception as stop_error:
                self.log("stop_unconfirmed", error=str(stop_error))


def load_points(path):
    points = json.loads(path.read_text(encoding="utf-8-sig")) if path else DEFAULT_POINTS
    if not isinstance(points, list) or not points:
        raise ValueError("点位文件必须是非空的六轴数组列表")
    for point in points:
        if not isinstance(point, list) or len(point) != 6:
            raise ValueError("每个点必须包含六个关节角度")
        for value, (low, high) in zip(point, JOINT_LIMITS):
            if isinstance(value, bool) or not isinstance(value, (float, int)) or not math.isfinite(value) or not low <= value <= high:
                raise ValueError("点位包含无效数值或超出关节范围")
    if points[0] != HOME or points[-1] != HOME:
        raise ValueError("同组六轴动作必须从HOME开始并回到HOME")
    return points


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--execute", action="store_true", help="执行实机测试；默认仅打印方案")
    parser.add_argument("--port", default="COM3", help="设备串口")
    parser.add_argument("--folder", type=Path, help="独立输出目录，不得复用已有结果目录")
    parser.add_argument("--stlink-log", type=Path, help="正在增长的v3只读采样日志")
    parser.add_argument("--points", type=Path, help="六轴角度数组JSON文件，三组共用")
    parser.add_argument("--speed", type=float, default=5, help="运动指令速度参数，范围0～5（不含0）")
    parser.add_argument("--gap", type=float, default=30, help="组间间隔秒数，至少30秒")
    parser.add_argument("--settle", type=float, default=2, help="各组模式建立后的观察秒数，至少1秒")
    args = parser.parse_args()
    try:
        points = load_points(args.points)
        if not math.isfinite(args.speed) or not 0 < args.speed <= 5:
            raise ValueError("速度必须大于0且不超过5")
        if not math.isfinite(args.gap) or args.gap < 30 or not math.isfinite(args.settle) or args.settle < 1:
            raise ValueError("组间间隔至少30秒，稳定观察至少1秒")
        if not args.execute:
            print(json.dumps(dict(版本=VERSION, 点位=points, 速度=args.speed,
                                  组间间隔秒=args.gap, 分组=[g[1] for g in GROUPS]), ensure_ascii=False, indent=2))
            print("当前仅预览，未连接设备。执行前关闭占用串口的控制台，确认空载、监护及路径安全。")
            return 0
        if not args.folder or not args.stlink_log:
            raise ValueError("实机执行必须指定--folder和--stlink-log")
        sampler = Sampler(args.stlink_log)
        sampler.latest()
        args.folder.mkdir(parents=True, exist_ok=False)
        session = Session(args.port, args.folder / "serial")
        comparison = Comparison(session, sampler, args.folder)
        try:
            comparison.run(points, args.speed, args.gap, args.settle)
            return 0
        except (Exception, KeyboardInterrupt) as error:
            comparison.abort(error)
            print("测试中止：" + str(error), flush=True)
            return 1
        finally:
            comparison.events.close()
            session.close()
    except (OSError, ValueError, RuntimeError) as error:
        print("未开始测试：" + str(error), flush=True)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
