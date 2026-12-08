import argparse
from datetime import datetime
from pathlib import Path
import re
import time

import serial


class Probe:
    def __init__(self, port):
        folder = Path(__file__).parent / 'results'
        folder.mkdir(exist_ok=True)
        self.path = folder / f'control-{datetime.now():%Y%m%d-%H%M%S}.log'
        self.log = self.path.open('x', encoding='utf-8')
        self.started = time.monotonic()
        self.connection = serial.Serial(port, 115200, timeout=0.05, write_timeout=1)
        self.buffer = b''
        self.request = 100
        self.lines = {}
        self.sent_at = {}
        self.results = []
        self.record('LOG ' + str(self.path))

    def record(self, text):
        entry = f'{time.monotonic() - self.started:8.3f} {text}'
        print(entry, flush=True)
        self.log.write(entry + '\n')
        self.log.flush()

    def send(self, command):
        self.request += 1
        request = self.request
        self.lines[request] = []
        self.sent_at[request] = time.monotonic()
        wire = f'T:{request} {command}'
        self.record('TX ' + wire)
        self.connection.write((wire + '\n').encode('ascii'))
        return request

    def pump(self, seconds=0.05):
        end = time.monotonic() + seconds
        while time.monotonic() < end:
            self.buffer += self.connection.read(self.connection.in_waiting or 1)
            while b'\n' in self.buffer:
                raw, _, self.buffer = self.buffer.partition(b'\n')
                line = raw.decode('utf-8', errors='replace').strip()
                if not line:
                    continue
                self.record('RX ' + line)
                match = re.match(r'R:(\d+) (.*)', line)
                if match:
                    self.lines.setdefault(int(match[1]), []).append(match[2])

    def wait(self, request, predicate, timeout=5, allow_error=False):
        end = time.monotonic() + timeout
        while time.monotonic() < end:
            for line in self.lines[request]:
                if ' Error:' in line and not allow_error:
                    raise RuntimeError(line)
                if predicate(line):
                    return line
            self.pump()
        raise TimeoutError(f'request={request} timeout={timeout}')

    def command(self, command, tag, timeout=5):
        request = self.send(command)
        line = self.wait(request, lambda value: value.startswith(tag + ' OK'), timeout)
        elapsed = time.monotonic() - self.sent_at[request]
        self.results.append((command, elapsed))
        self.record(f'PASS {command} elapsed={elapsed:.3f}s response={line}')
        return line

    def status(self, state='NORMAL', enabled=1, active=0, queue=0):
        request = self.send('#STATUS')
        self.wait(request, lambda value: value == 'Status End')
        text = '\n'.join(self.lines[request])
        assert f'STATE:{state}' in text, text
        assert f'ENABLED:{enabled} ' in text, text
        assert f'ACTIVE:{active} ' in text, text
        if queue is not None:
            assert f'QUEUE:{queue}' in text, text
        assert 'FAULT:none ' in text, text
        return text

    def joints(self):
        text = self.command('#GETJPOS', 'GetJPos')
        return [float(value) for value in text.split()[2:8]]

    def rejected(self, command, state):
        request = self.send(command)
        self.wait(request, lambda line: f'Error: state={state}' in line, allow_error=True)
        self.record(f'PASS rejected {command} state={state}')

    def move(self, angle):
        request = self.send(f'&{angle},0,90,0,0,0,5')
        self.wait(request, lambda line: line.startswith('Move Accepted'))
        return request

    def motion_done(self, request):
        line = self.wait(request, lambda value: value.startswith('Move OK'), timeout=15)
        self.record(f'PASS motion request={request} {line}')

    def close(self):
        self.connection.close()
        self.log.close()


def run_basic(probe):
    probe.status()
    for index in range(3):
        probe.command('!HD_C', 'HD_C', timeout=12)
        probe.status()
        probe.command('!HD_O', 'HD_O', timeout=12)
        probe.status()
        probe.record(f'PASS hand_cycle={index + 1}')
    probe.command('!HOME', 'Home', timeout=130)
    for angle in (2, -2, 0):
        probe.motion_done(probe.move(angle))
        actual = probe.joints()
        assert abs(actual[0] - angle) <= 0.5, actual
        probe.status()
    for _ in range(5):
        probe.command('#GETSPEED', 'GetSpeed')
        probe.joints()
    probe.record('PASS basic_suite')


def run_states(probe):
    probe.status()
    first = probe.move(5)
    probe.wait(first, lambda line: line == 'Task Executing')
    second = probe.move(0)
    probe.command('!PAUSE', 'Pause')
    probe.motion_done(first)
    probe.pump(0.3)
    probe.status(state='PAUSED', queue=None)
    assert not probe.lines[second] or all('Task Executing' not in line for line in probe.lines[second])
    assert abs(probe.joints()[0] - 5) <= 0.5
    probe.rejected('!HD_C', 'PAUSED')
    probe.rejected('!RGB_MODE 4', 'PAUSED')
    probe.command('!PAUSE', 'Pause')
    probe.command('!RESUME', 'Resume')
    probe.motion_done(second)
    probe.status()
    assert abs(probe.joints()[0]) <= 0.5
    probe.record('PASS pause_queue_resume')

    first = probe.move(5)
    probe.wait(first, lambda line: line == 'Task Executing')
    second = probe.move(0)
    probe.pump(0.15)
    probe.command('!STOP', 'Stop')
    probe.pump(0.3)
    probe.status(state='EMERGENCY_STOP', active=1, queue=1)
    stopped = probe.joints()
    probe.pump(0.4)
    stable = probe.joints()
    assert max(abs(a - b) for a, b in zip(stopped, stable)) <= 0.5, (stopped, stable)
    probe.rejected('!HD_C', 'EMERGENCY_STOP')
    probe.rejected('!PAUSE', 'EMERGENCY_STOP')
    probe.command('!STOP', 'Stop')
    probe.command('!RESUME', 'Resume')
    probe.motion_done(first)
    probe.motion_done(second)
    probe.status()
    assert abs(probe.joints()[0]) <= 0.5
    probe.command('!RESUME', 'Resume')
    probe.record('PASS stop_queue_resume')

    probe.command('!PAUSE', 'Pause')
    probe.command('!STOP', 'Stop')
    probe.status(state='EMERGENCY_STOP')
    probe.command('!RESUME', 'Resume')
    probe.status()
    probe.record('PASS pause_escalates_to_stop')


def run_hand_travel(probe):
    probe.status()
    for command, tag in (('!HD_C', 'HD_C'), ('!HD_O', 'HD_O')):
        probe.joints()
        before = probe.status()
        before_match = re.search(r'HD\[7\].* angle=([-\d.]+)', before)
        if before_match is None:
            raise ValueError("运动前状态缺少手爪角度")
        before_angle = float(before_match.group(1))
        probe.command(command, tag, timeout=12)
        probe.pump(0.5)
        probe.joints()
        after = probe.status()
        after_match = re.search(r'HD\[7\].* angle=([-\d.]+)', after)
        if after_match is None:
            raise ValueError("运动后状态缺少手爪角度")
        after_angle = float(after_match.group(1))
        travel = abs(after_angle - before_angle)
        probe.record(f'MEASURE hand command={command} before={before_angle} after={after_angle} travel={travel}')
        assert travel >= 100, f'insufficient_hand_travel={travel}'
    probe.record('PASS full_hand_travel')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', default='COM3')
    parser.add_argument('suite', choices=['basic', 'states', 'hand', 'close'])
    args = parser.parse_args()
    probe = Probe(args.port)
    try:
        if args.suite == 'basic':
            run_basic(probe)
        elif args.suite == 'states':
            run_states(probe)
        elif args.suite == 'hand':
            run_hand_travel(probe)
        else:
            probe.command('!CLOSE', 'Close', timeout=130)
            probe.status(enabled=0)
            actual = probe.joints()
            assert max(abs(a - b) for a, b in zip(actual, (0, -75, 180, 0, 0, 0))) <= 0.5, actual
        probe.record('PASS suite=' + args.suite)
    except BaseException as error:
        probe.record('FAIL ' + repr(error))
        probe.send('!STOP')
        probe.pump(0.5)
        probe.send('#STATUS')
        probe.pump(0.5)
        raise
    finally:
        probe.close()


if __name__ == '__main__':
    main()
