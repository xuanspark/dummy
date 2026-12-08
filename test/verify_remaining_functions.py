"""补齐提速连发、运动中替换和重复关闭启动的实机验证。"""

import argparse
import re

from verify_joint_sequence import HOME, POSITIVE, NEGATIVE, SequenceProbe, near
from verify_motion_recovery import healthy
from verify_fast_recovery import wait_done, check_order, completed


SPEED = 15
REST = [0, -75, 180, 0, 0, 0]


def enqueue(probe, targets):
    requests = [probe.send('&' + ','.join(str(value) for value in target) + f',{SPEED}') for target in targets]
    for request in requests:
        probe.wait(request, lambda line: line.startswith('Move Accepted'))
    probe.wait(requests[0], lambda line: line == 'Task Executing')
    return requests


def burst(probe):
    probe.command('#CMDMODE 1', 'CmdMode')
    for cycle in range(3):
        requests = enqueue(probe, [POSITIVE, NEGATIVE, HOME, NEGATIVE, POSITIVE, HOME])
        wait_done(probe, requests)
        check_order(probe, requests)
        probe.record(f'速度 15 六条连发完成第 {cycle + 1} 轮')


def replace(probe):
    probe.command('#CMDMODE 2', 'CmdMode')
    for cycle in range(3):
        requests = enqueue(probe, [POSITIVE])
        probe.pump(0.8)
        before = probe.joints()
        assert all(1 < abs(value - home) < 29 for value, home in zip(before, HOME)), before
        assert not completed(probe, requests[0])
        replacement = probe.send('&0,0,90,0,0,0,15')
        probe.wait(replacement, lambda line: line.startswith('Move Replaced'))
        wait_done(probe, requests)
        near(probe.joints(), HOME)
        healthy(probe)
        probe.record(f'速度 15 目标替换完成第 {cycle + 1} 轮，替换前位置 {before}')


def hand_angle(status):
    match = re.search(r'HD\[7\].*angle=([-\d.]+)', status)
    if match is None:
        raise ValueError("状态缺少手爪角度")
    return float(match.group(1))


def lifecycle(probe):
    probe.command('#CMDMODE 2', 'CmdMode')
    for cycle in range(2):
        probe.command('!HD_O', 'HD_O', 15)
        opened = hand_angle(healthy(probe))
        # 系统姿态动作速度由当前固件固定为 10，不冒称按 15 执行。
        probe.command('!CLOSE', 'Close', 130)
        status = healthy(probe, enabled=0)
        closed = hand_angle(status)
        assert abs(closed - opened) >= 100, (opened, closed)
        near(probe.joints(), REST)
        assert 'HOMED:0 ' in status, status
        probe.command('!START', 'Started', 40)
        status = healthy(probe)
        assert 'HOMED:0 ' in status, status
        near(probe.joints(), REST)
        probe.command('!HOME', 'Home', 40)
        status = healthy(probe)
        assert 'HOMED:1 ' in status, status
        near(probe.joints(), HOME)
        probe.record(f'关闭启动完成第 {cycle + 1} 轮，手爪端点 {opened} / {closed}')


def run(probe, phase):
    healthy(probe, state='EMERGENCY_STOP')
    near(probe.joints(), HOME)
    probe.command('!RESUME', 'Resume')
    {'burst': burst, 'replace': replace, 'lifecycle': lifecycle}[phase](probe)
    probe.command('#CMDMODE 2', 'CmdMode')
    probe.command('!STOP', 'Stop')
    healthy(probe, state='EMERGENCY_STOP')
    near(probe.joints(), HOME)
    probe.command('#GETSPEED', 'GetSpeed')
    probe.record(f'剩余功能协议与回读检查完成：{phase}，已回 HOME 急停')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('phase', choices=['burst', 'replace', 'lifecycle'])
    args = parser.parse_args()
    probe = SequenceProbe('COM3')
    probe.request = 13000
    try:
        run(probe, args.phase)
    except BaseException as error:
        probe.record('剩余功能测试中止：' + repr(error))
        try:
            probe.command('!STOP', 'Stop')
        except BaseException as stop_error:
            probe.record('急停响应未确认：' + repr(stop_error))
        raise
    finally:
        probe.close()
