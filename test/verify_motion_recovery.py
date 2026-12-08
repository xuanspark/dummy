"""本地实机复测：每个阶段显式运行，首次异常后中止并保留日志。"""

import argparse
import json
import re
import sys
import time

from verify_control_hardware import Probe


HOME = [0, 0, 90, 0, 0, 0]


def healthy(probe, **kwargs):
    status = probe.status(**kwargs)
    assert 'CAN_DROP:0' in status, status
    for node in range(1, 8):
        label = f'J[{node}]' if node < 7 else 'HD[7]'
        assert label + ' OL' in status, status
    return status


def begin_move(probe, target, speed=5):
    request = probe.send('&' + ','.join(str(value) for value in target) + f',{speed}')
    probe.wait(request, lambda line: line.startswith('Move Accepted'))
    probe.wait(request, lambda line: line == 'Task Executing')
    return request


def finish_move(probe, request, target):
    probe.wait(request, lambda line: line.startswith('Move OK'), 30)
    actual = probe.joints()
    assert max(abs(a - b) for a, b in zip(actual, target)) <= 0.5, (actual, target)
    healthy(probe)


def axes(probe):
    healthy(probe)
    for axis in range(6):
        for offset in (2, -2, 0):
            target = HOME.copy()
            target[axis] += offset
            finish_move(probe, begin_move(probe, target), target)
        target = HOME.copy()
        target[axis] += 8
        request = begin_move(probe, target, 2)
        probe.pump(0.15)
        before = probe.joints()
        assert not any(line.startswith('Move OK') for line in probe.lines[request])
        probe.command('!STOP', 'Stop')
        first = probe.joints()
        probe.pump(0.4)
        second = probe.joints()
        assert max(abs(a - b) for a, b in zip(first, second)) <= 0.5, (first, second)
        healthy(probe, state='EMERGENCY_STOP', active=1)
        probe.record('急停编码器采样 ' + json.dumps({
            'axis': axis + 1, 'before': before, 'first': first, 'second': second
        }))
        probe.command('!RESUME', 'Resume')
        finish_move(probe, request, target)
        finish_move(probe, begin_move(probe, HOME), HOME)
        probe.record(f'逐轴往返及急停恢复通过 J{axis + 1}')


def states(probe):
    healthy(probe)
    probe.command('#CMDMODE 1', 'CmdMode')
    target = HOME.copy()
    target[0] = 5
    first = begin_move(probe, target, 2)
    second = probe.send('&0,0,90,0,0,0,2')
    probe.wait(second, lambda line: line.startswith('Move Accepted'))
    probe.command('!PAUSE', 'Pause')
    probe.wait(first, lambda line: line.startswith('Move OK'), 30)
    probe.pump(0.2)
    healthy(probe, state='PAUSED', queue=None)
    assert abs(probe.joints()[0] - 5) <= 0.5
    assert not any(line == 'Task Executing' for line in probe.lines[second])
    probe.rejected('&0,0,90,0,0,0,2', 'PAUSED')
    probe.command('!RESUME', 'Resume')
    finish_move(probe, second, HOME)
    probe.record('顺序队列暂停恢复通过')

    first = begin_move(probe, target, 2)
    second = probe.send('&0,0,90,0,0,0,2')
    probe.wait(second, lambda line: line.startswith('Move Accepted'))
    probe.command('!STOP', 'Stop')
    healthy(probe, state='EMERGENCY_STOP', active=1, queue=1)
    probe.rejected('!HD_C', 'EMERGENCY_STOP')
    probe.rejected('!PAUSE', 'EMERGENCY_STOP')
    probe.command('!STOP', 'Stop')
    probe.command('!RESUME', 'Resume')
    probe.wait(first, lambda line: line.startswith('Move OK'), 30)
    finish_move(probe, second, HOME)
    probe.command('!PAUSE', 'Pause')
    probe.command('!STOP', 'Stop')
    healthy(probe, state='EMERGENCY_STOP')
    probe.command('!RESUME', 'Resume')
    probe.record('急停保留队列及状态升级通过')
    for mode in (1, 2, 3):
        probe.command(f'#CMDMODE {mode}', 'CmdMode')
        reply = probe.command('#GETCMDMODE', 'GetCmdMode')
        assert f'MODE:{mode} ' in reply
        target = HOME.copy()
        target[0] = 1
        finish_move(probe, begin_move(probe, target, 2), target)
        finish_move(probe, begin_move(probe, HOME, 2), HOME)
    tuning(probe)
    probe.record('三种运动模式及调参模式拒绝路径通过，已恢复模式2')


def tuning(probe):
    probe.command('#CMDMODE 4', 'CmdMode')
    before = probe.joints()
    request = probe.send('&1,0,90,0,0,0,2')
    probe.wait(request, lambda line: line.startswith('Move Error: task_failed'), allow_error=True)
    after = probe.joints()
    assert max(abs(a - b) for a, b in zip(before, after)) <= 0.5
    healthy(probe)
    probe.command('#CMDMODE 2', 'CmdMode')
    probe.record('调参模式按设计拒绝点位运动，已恢复模式2')


def hand(probe):
    healthy(probe)
    probe.command('!HD_DIS', 'HD_DIS', 15)
    healthy(probe)
    probe.command('!HD_EN', 'HD_EN', 15)
    for cycle in range(3):
        samples = []
        for command, tag in [('!HD_O', 'HD_O'), ('!HD_C', 'HD_C')]:
            probe.command(command, tag, 15)
            status = healthy(probe)
            match = re.search(r'HD\[7\].*angle=([-\d.]+)', status)
            if match is None:
                raise ValueError("状态缺少手爪角度")
            samples.append(float(match.group(1)))
        probe.record('手爪行程采样 ' + json.dumps({'cycle': cycle + 1, 'angles': samples}))
        assert abs(samples[1] - samples[0]) >= 100, samples


def endurance(probe, seconds):
    healthy(probe)
    started = time.monotonic()
    cycles = 0
    while time.monotonic() - started < seconds:
        for offset in (2, -2, 0):
            target = HOME.copy()
            target[0] = offset
            finish_move(probe, begin_move(probe, target, 2), target)
        cycles += 1
        probe.record(f'持续运行已完成 {cycles} 轮，用时 {time.monotonic() - started:.1f} 秒')
    probe.record(f'持续运行通过，共 {cycles} 轮')


def main():
    reconfigure = getattr(sys.stdout, "reconfigure", None)
    if callable(reconfigure):
        reconfigure(encoding='utf-8')
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('phase', choices=['axes', 'states', 'tuning', 'hand', 'endurance'])
    parser.add_argument('--port', default='COM3')
    parser.add_argument('--seconds', type=int, default=600)
    args = parser.parse_args()
    probe = Probe(args.port)
    try:
        if args.phase == 'endurance':
            endurance(probe, args.seconds)
        else:
            globals()[args.phase](probe)
        probe.record('本阶段通过：' + args.phase)
    except BaseException as error:
        probe.record('本阶段中止：' + repr(error))
        # 连接超时保留现场；仍可通信的断言失败先急停，不继续剩余动作。
        if not isinstance(error, TimeoutError):
            probe.command('!STOP', 'Stop')
        raise
    finally:
        probe.close()


if __name__ == '__main__':
    main()
