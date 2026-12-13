#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
拖拽示教录制/回放脚本

功能：
  1. 录制模式: 高频采集 #GETJPOS，记录关节角度+手爪状态，保存为 JSON
  2. 回放模式: 读取录制文件，逐帧发送关节运动指令
  3. 压力测试: 连续发送 #GETJPOS 测试通信稳定性

响应格式: GetJPos OK J1 J2 J3 J4 J5 J6 H:方向:比例 或 H:2
  手爪反馈无效时不录制该帧。

用法：
  python test_teach_record.py                    # 自动检测串口 → 菜单
  python test_teach_record.py COM12              # 指定端口
  python test_teach_record.py -r                 # 直接录制
  python test_teach_record.py -p <file.json>     # 回放指定文件
  python test_teach_record.py -s                 # 压力测试
"""

import sys
import os
import time
import json
import serial
import serial.tools.list_ports
from typing import Optional, List, Dict
from datetime import datetime

# Windows 按键检测
if sys.platform == 'win32':
    import msvcrt


# ── 配置 ──
DEFAULT_RECORD_HZ = 10      # 默认录制频率 (Hz)
DEFAULT_PLAYBACK_SPEED = 1.0 # 回放速度倍率
JOINT_MOVE_THRESHOLD = 0.5   # 关节变化阈值(度)，低于此不记录(去重)


def auto_detect_port() -> Optional[str]:
    ports = serial.tools.list_ports.comports()
    if not ports:
        print("  未检测到串口设备")
        return None
    print("\n  检测到串口:")
    for i, p in enumerate(ports, 1):
        print(f"    {i}. {p.device:8s} - {p.description}")
    keywords = ['STM32', 'STLink', 'Virtual COM', 'USB Serial', 'USB 串行']
    for p in ports:
        if any(k.lower() in p.description.lower() for k in keywords):
            print(f"  -> 自动选择: {p.device}")
            return p.device
    print(f"  -> 使用第一个: {ports[0].device}")
    return ports[0].device


class RobotConnection:
    def __init__(self, port: Optional[str] = None, baudrate: int = 115200):
        if port is None or port.lower() == 'auto':
            port = auto_detect_port()
            if not port:
                sys.exit(1)
        self.port = port
        self.baudrate = baudrate
        self.ser = None
        self._connect()

    def _connect(self):
        try:
            if self.ser and self.ser.is_open:
                self.ser.close()
        except Exception:
            pass
        try:
            self.ser = serial.Serial(self.port, self.baudrate, timeout=0.5)
            time.sleep(0.3)
            self.ser.reset_input_buffer()
        except Exception as e:
            print(f"  连接失败: {self.port} -> {e}")
            self.ser = None
            sys.exit(1)

    def send(self, cmd: str, wait: float = 0.1) -> List[str]:
        if not self.ser or not self.ser.is_open:
            return []
        try:
            self.ser.reset_input_buffer()
            self.ser.write(f"{cmd}\n".encode())
            time.sleep(wait)
            lines = []
            while self.ser.in_waiting:
                line = self.ser.readline().decode(errors='ignore').strip()
                if line:
                    lines.append(line)
            return lines
        except (serial.SerialException, PermissionError, OSError):
            return []

    def get_jpos(self) -> Optional[Dict]:
        """查询关节位置，返回 {joints: [6], hand: 0/1, raw: str}"""
        resp = self.send("#GETJPOS", wait=0.05)
        if not resp:
            return None
        for line in resp:
            if line.startswith("GetJPos OK "):
                return self._parse_jpos(line)
        return None

    def _parse_jpos(self, line: str) -> Optional[Dict]:
        """解析 'GetJPos OK J1 J2 J3 J4 J5 J6 H:N'"""
        try:
            # 剥离前缀 'GetJPos OK '
            parts = line[len("GetJPos OK "):].strip().split()
            # 找 H: 字段
            hand = None
            joint_parts = []
            for p in parts:
                if p == "HAND_VALID:0":
                    return None
                if p.startswith("H:"):
                    hand = int(p.split(":")[1])
                else:
                    joint_parts.append(float(p))
            if len(joint_parts) < 6 or hand not in (0, 1, 2):
                return None
            return {
                'joints': joint_parts[:6],
                'hand': hand,
                'raw': line
            }
        except (ValueError, IndexError):
            return None

    def close(self):
        try:
            if self.ser and self.ser.is_open:
                self.ser.close()
        except Exception:
            pass


def joints_changed(prev: List[float] | None, curr: List[float], threshold: float) -> bool:
    """判断关节是否有足够变化"""
    if prev is None:
        return True
    return any(abs(a - b) > threshold for a, b in zip(prev, curr))


def record_teach(conn: RobotConnection):
    """录制模式"""
    print(f"\n{'='*60}")
    print("  拖拽示教录制")
    print(f"{'='*60}")

    # 参数设置
    try:
        hz_str = input(f"  采集频率 Hz [{DEFAULT_RECORD_HZ}]: ").strip()
        hz = int(hz_str) if hz_str else DEFAULT_RECORD_HZ
        hz = max(1, min(100, hz))
    except ValueError:
        hz = DEFAULT_RECORD_HZ

    try:
        thresh_str = input(f"  变化阈值(度) [{JOINT_MOVE_THRESHOLD}]: ").strip()
        threshold = float(thresh_str) if thresh_str else JOINT_MOVE_THRESHOLD
    except ValueError:
        threshold = JOINT_MOVE_THRESHOLD

    interval = 1.0 / hz
    frames = []
    prev_joints = None

    # 验证连接
    test = conn.get_jpos()
    if test is None:
        print("  错误: 无法获取关节位置，请检查设备")
        return
    print(f"\n  当前位置: {test['raw']}")
    print(f"  采集频率: {hz} Hz | 间隔: {interval*1000:.0f}ms | 阈值: {threshold}°")
    print(f"\n  按 Enter 开始录制...")
    try:
        input()
    except (KeyboardInterrupt, EOFError):
        print("  取消录制")
        return

    print("  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━")
    print("  ▶ 录制中! 拖动机械臂, 按 Q 或 ESC 停止并保存")
    print("  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━")
    t0 = time.time()
    sample_count = 0
    saved_count = 0
    last_print_time = 0
    recording = True

    while recording:
        try:
            loop_start = time.time()

            # 检测按键停止（Windows: Q/ESC）
            if sys.platform == 'win32' and msvcrt.kbhit():
                key = msvcrt.getch()
                if key in (b'q', b'Q', b'\x1b', b'\x03'):  # q/Q/ESC/Ctrl+C
                    recording = False
                    break

            data = conn.get_jpos()
            sample_count += 1

            if data:
                if joints_changed(prev_joints, data['joints'], threshold):
                    elapsed = time.time() - t0
                    frame = {
                        'time': round(elapsed, 3),
                        'joints': [round(j, 2) for j in data['joints']],
                        'hand': data['hand']
                    }
                    frames.append(frame)
                    prev_joints = data['joints']
                    saved_count += 1

                # 实时显示（每0.2s刷新一次）
                now = time.time()
                if now - last_print_time >= 0.2:
                    elapsed = now - t0
                    j = data['joints']
                    sys.stdout.write(
                        f"\r  ● REC {elapsed:6.1f}s | 采样:{sample_count} 存帧:{saved_count} | "
                        f"J:{j[0]:7.2f} {j[1]:7.2f} {j[2]:7.2f} {j[3]:7.2f} {j[4]:7.2f} {j[5]:7.2f} "
                        f"H:{data['hand']}  "
                    )
                    sys.stdout.flush()
                    last_print_time = now

            # 精确间隔控制
            elapsed_loop = time.time() - loop_start
            sleep_time = interval - elapsed_loop
            if sleep_time > 0:
                time.sleep(sleep_time)

        except KeyboardInterrupt:
            recording = False

    total_time = time.time() - t0
    print(f"\n\n  ■ 录制结束: {total_time:.1f}s, 采样{sample_count}次, 存储{saved_count}帧")

    if not frames:
        print("  没有录制到任何数据")
        return

    # 保存
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    default_name = f"teach_{timestamp}.json"
    name = input(f"  保存文件名 [{default_name}]: ").strip()
    if not name:
        name = default_name
    if not name.endswith('.json'):
        name += '.json'

    filepath = os.path.join(os.path.dirname(__file__), name)
    record = {
        'info': {
            'created': datetime.now().isoformat(),
            'duration': round(total_time, 2),
            'samples': sample_count,
            'frames': len(frames),
            'hz': hz,
            'threshold': threshold,
            'effective_hz': round(len(frames) / total_time, 1) if total_time > 0 else 0,
        },
        'frames': frames
    }

    with open(filepath, 'w', encoding='utf-8') as f:
        json.dump(record, f, indent=2, ensure_ascii=False)
    print(f"  已保存: {filepath} ({len(frames)} 帧, {os.path.getsize(filepath)/1024:.1f} KB)")


def playback_teach(conn: RobotConnection, filepath: str | None = None):
    """回放模式"""
    print(f"\n{'='*60}")
    print("  示教回放")
    print(f"{'='*60}")

    if not filepath:
        # 列出可用的录制文件
        base_dir = os.path.dirname(__file__)
        files = [f for f in os.listdir(base_dir) if f.endswith('.json')]
        if not files:
            print("  没有找到 .json 录制文件")
            return
        files.sort(reverse=True)
        print("  可用录制文件:")
        for i, f in enumerate(files, 1):
            fpath = os.path.join(base_dir, f)
            size = os.path.getsize(fpath) / 1024
            print(f"    {i}. {f} ({size:.1f} KB)")
        try:
            idx = int(input("  选择文件编号: ").strip()) - 1
            filepath = os.path.join(base_dir, files[idx])
        except (ValueError, IndexError):
            print("  无效选择")
            return

    with open(filepath, 'r', encoding='utf-8') as f:
        record = json.load(f)

    info = record.get('info', {})
    frames = record.get('frames', [])
    print(f"  文件: {os.path.basename(filepath)}")
    print(f"  帧数: {len(frames)} | 时长: {info.get('duration', '?')}s | 频率: {info.get('effective_hz', '?')} Hz")

    if not frames:
        print("  文件无帧数据")
        return

    # 回放速度
    try:
        speed_str = input(f"  回放速度倍率 [{DEFAULT_PLAYBACK_SPEED}]: ").strip()
        speed = float(speed_str) if speed_str else DEFAULT_PLAYBACK_SPEED
        speed = max(0.1, min(10.0, speed))
    except ValueError:
        speed = DEFAULT_PLAYBACK_SPEED

    # 自动 START + HOME
    print("\n  准备机器人...")
    resp = conn.send("!START", wait=8.0)
    start_ok = resp and any("Start OK" in r for r in resp)
    if not start_ok:
        print(f"  !START 响应: {resp}")
        ans = input("  启动可能失败，继续? [y/N]: ").strip().lower()
        if ans != 'y':
            return
    else:
        print(f"  !START -> {resp[-1] if resp else '?'}")

    resp = conn.send("!HOME", wait=10.0)
    home_ok = resp and any("Home OK" in r for r in resp)
    if not home_ok:
        print(f"  !HOME 响应: {resp}")
        ans = input("  归零可能失败，继续? [y/N]: ").strip().lower()
        if ans != 'y':
            return
    else:
        print(f"  !HOME -> {resp[-1] if resp else '?'}")

    print(f"\n  ▶ 回放中... (速度: {speed}x, 按 Q/ESC 停止)")

    last_hand = None
    stopped = False
    try:
        for i, frame in enumerate(frames):
            # 按键检测停止
            if sys.platform == 'win32' and msvcrt.kbhit():
                key = msvcrt.getch()
                if key in (b'q', b'Q', b'\x1b', b'\x03'):
                    stopped = True
                    break

            j = frame['joints']
            hand = frame.get('hand', 0)

            # 发送关节运动指令: >j1,j2,j3,j4,j5,j6
            cmd = f">{j[0]},{j[1]},{j[2]},{j[3]},{j[4]},{j[5]}"
            conn.send(cmd, wait=0.02)

            # 手爪状态变化时发送
            if last_hand is not None and hand != last_hand:
                if hand == 1:
                    conn.send("!HD_O", wait=0.02)
                else:
                    conn.send("!HD_C", wait=0.02)
            last_hand = hand

            # 计算到下一帧的间隔
            if i + 1 < len(frames):
                dt = (frames[i + 1]['time'] - frame['time']) / speed
                if dt > 0:
                    time.sleep(dt)

            # 进度显示
            progress = (i + 1) / len(frames) * 100
            sys.stdout.write(
                f"\r  [{progress:5.1f}%] {i+1}/{len(frames)} | "
                f"J:{j[0]:7.2f} {j[1]:7.2f} {j[2]:7.2f} {j[3]:7.2f} {j[4]:7.2f} {j[5]:7.2f} "
                f"H:{hand}  "
            )
            sys.stdout.flush()

    except KeyboardInterrupt:
        stopped = True

    if stopped:
        print("\n  用户中断回放")
        conn.send("!STOP", wait=0.1)
    else:
        print(f"\n  ■ 回放完成 ({len(frames)} 帧)")


def stress_test(conn: RobotConnection):
    """#GETJPOS 压力测试"""
    print(f"\n{'='*60}")
    print("  #GETJPOS 压力测试")
    print(f"{'='*60}")

    try:
        count_str = input("  测试次数 [500]: ").strip()
        count = int(count_str) if count_str else 500
    except ValueError:
        count = 500

    print(f"  发送 {count} 次 #GETJPOS ...")

    ok = 0
    fail = 0
    parse_fail = 0
    t0 = time.time()

    for i in range(count):
        data = conn.get_jpos()
        if data is None:
            resp = conn.send("#GETJPOS", wait=0.05)
            if resp:
                parse_fail += 1
            else:
                fail += 1
        else:
            ok += 1

        if (i + 1) % 50 == 0:
            elapsed = time.time() - t0
            rate = (i + 1) / elapsed
            sys.stdout.write(f"\r  进度: {i+1}/{count} | 成功:{ok} 失败:{fail} 解析错:{parse_fail} | {rate:.1f}/s  ")
            sys.stdout.flush()

    elapsed = time.time() - t0
    rate = count / elapsed if elapsed > 0 else 0

    print(f"\n\n  结果:")
    print(f"    总计: {count} 次, 耗时: {elapsed:.1f}s")
    print(f"    成功: {ok} ({ok/count*100:.1f}%)")
    print(f"    通信失败: {fail}")
    print(f"    解析失败: {parse_fail}")
    print(f"    吞吐率: {rate:.1f} 次/s")
    print(f"    平均延迟: {elapsed/count*1000:.1f}ms")

    # 检查手爪字段
    print("\n  手爪支持检测:")
    data = conn.get_jpos()
    if data:
        print(f"    响应: {data['raw']}")
        if 'H:' in data['raw']:
            print(f"    手爪状态: {data['raw'].split()[-1]} ✓")
        else:
            print("    !! 响应中没有 H: 字段，固件未更新 !!")
    else:
        print("    无法获取位置数据")


def print_menu():
    print(f"\n{'─'*50}")
    print("  示教录制菜单:")
    print("    1. 录制 (Record)")
    print("    2. 回放 (Playback)")
    print("    3. 压力测试 (Stress)")
    print("    4. 实时监控 (Monitor)")
    print("    q. 退出")
    print(f"{'─'*50}")


def realtime_monitor(conn: RobotConnection):
    """实时位置监控"""
    print(f"\n{'='*60}")
    print("  实时位置监控 (Ctrl+C 停止)")
    print(f"{'='*60}")
    try:
        while True:
            data = conn.get_jpos()
            if data:
                j = data['joints']
                sys.stdout.write(
                    f"\r  J: {j[0]:7.2f} {j[1]:7.2f} {j[2]:7.2f} {j[3]:7.2f} {j[4]:7.2f} {j[5]:7.2f}  H:{data['hand']}  "
                )
                sys.stdout.flush()
            time.sleep(0.1)
    except KeyboardInterrupt:
        print("\n  监控停止")


def main():
    args = sys.argv[1:]
    port = None
    mode = None
    playback_file = None

    i = 0
    while i < len(args):
        a = args[i]
        if a == '-r':
            mode = 'record'
        elif a == '-s':
            mode = 'stress'
        elif a == '-m':
            mode = 'monitor'
        elif a == '-p':
            mode = 'playback'
            if i + 1 < len(args):
                i += 1
                playback_file = args[i]
        else:
            port = a
        i += 1

    print(f"\n{'#'*60}")
    print(f"  拖拽示教工具 - {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    print(f"{'#'*60}")

    conn = RobotConnection(port)

    # 连接验证
    data = conn.get_jpos()
    if data:
        print(f"  通信正常 | 当前: {data['raw']}")
    else:
        print("  警告: 无法获取关节位置")

    try:
        if mode == 'record':
            record_teach(conn)
        elif mode == 'playback':
            playback_teach(conn, playback_file)
        elif mode == 'stress':
            stress_test(conn)
        elif mode == 'monitor':
            realtime_monitor(conn)
        else:
            while True:
                print_menu()
                choice = input("  请选择: ").strip().lower()
                if choice in ('q', 'quit', 'exit'):
                    break
                elif choice == '1':
                    record_teach(conn)
                elif choice == '2':
                    playback_teach(conn)
                elif choice == '3':
                    stress_test(conn)
                elif choice == '4':
                    realtime_monitor(conn)
                else:
                    print("  无效选择")
    except KeyboardInterrupt:
        print("\n  退出")
    finally:
        conn.close()
        print("  连接已关闭\n")


if __name__ == "__main__":
    main()
