#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
新功能测试脚本 - 针对第21-22批优化点
测试内容：
  1. #ONLINE 在线检测（全部 + 单节点）
  2. #GET_DCE 实时DCE查询（三种模式）
  3. !RGB_MODE 0-11
  4. !START 工作前在线校验
  5. 急停/暂停/恢复（每步5秒观察灯效）
  6. 查询命令 + #GETJPOS x100 压力测试
  7. #REBOOT 重启测试（含单节点重启 + 用户确认）
  8. #OFFSET_J 偏移测试（含危险操作确认）

用法：
  python test_new_features.py              # 自动检测串口 → 菜单选择
  python test_new_features.py COM12        # 指定端口 → 菜单选择
  python test_new_features.py -a           # 运行全部自动测试
  python test_new_features.py -i           # 直接进入交互模式
  python test_new_features.py 3            # 只运行第3项测试
  python test_new_features.py 3 COM12      # 指定端口 + 只运行第3项
"""

import sys
import time
import serial
import serial.tools.list_ports
from typing import Optional, List

# ── 等待时间（秒）──
WAIT_FAST    = 0.15   # 立即响应命令
WAIT_DEFAULT = 0.3    # 通用命令
WAIT_CAN     = 0.5    # CAN 查询需等回调
WAIT_CAN_ALL = 1.0    # 全节点 CAN 查询
WAIT_BLOCK   = 8.0    # 阻塞操作 (HOME/CLOSE/START)

# 命令等待时间映射
CMD_WAIT = {
    '!STOP': WAIT_FAST, '!PAUSE': WAIT_FAST, '!RESUME': WAIT_FAST,
    '!START': WAIT_BLOCK, '!HOME': WAIT_BLOCK, '!CLOSE': WAIT_BLOCK,
    '!RGB_MODE': WAIT_DEFAULT,
    '#ONLINE': WAIT_CAN, '#GET_DCE': WAIT_CAN,
    '#GETJPOS': WAIT_DEFAULT, '#GETLPOS': WAIT_DEFAULT, '#GETSPEED': WAIT_DEFAULT,
}

# ── 统计 ──
_pass_count = 0
_fail_count = 0


def auto_detect_port() -> Optional[str]:
    """自动检测串口，优先 STM32/USB Serial 设备"""
    ports = serial.tools.list_ports.comports()
    if not ports:
        print("  未检测到任何串口设备")
        return None

    print("\n  检测到串口:")
    for i, p in enumerate(ports, 1):
        print(f"    {i}. {p.device:8s} - {p.description}")

    keywords = ['STM32', 'STLink', 'Virtual COM', 'USB Serial', 'USB 串行']
    for p in ports:
        desc = p.description.lower()
        if any(k.lower() in desc for k in keywords):
            print(f"  -> 自动选择: {p.device} ({p.description})")
            return p.device

    print(f"  -> 未识别 STM32，使用第一个: {ports[0].device}")
    return ports[0].device


class FirmwareTester:
    def __init__(self, port: Optional[str] = None, baudrate: int = 115200):
        if port is None or port.lower() == 'auto':
            port = auto_detect_port()
            if port is None:
                sys.exit(1)

        self.port = port
        self.baudrate = baudrate
        self.ser = None
        self._connect()

        # 验证连接：发一条查询看是否有响应
        resp = self.send('#GETSPEED', wait=WAIT_DEFAULT)
        if resp and any('SPEED' in r for r in resp):
            print(f"  已连接: {self.port} @ {baudrate} (通信正常)")
        else:
            print(f"  已连接: {self.port} @ {baudrate} (注意: 未收到预期响应, 设备可能未启动)")

    def _connect(self):
        """打开串口连接"""
        try:
            if self.ser and self.ser.is_open:
                self.ser.close()
        except Exception:
            pass
        try:
            self.ser = serial.Serial(self.port, self.baudrate, timeout=1.5)
            time.sleep(0.3)
            self.ser.reset_input_buffer()
        except Exception as e:
            print(f"  串口连接失败: {self.port} -> {e}")
            self.ser = None

    def reconnect(self, max_wait: float = 10.0):
        """等待串口恢复并重连（设备重启后USB会重新枚举）"""
        print(f"  串口断开，等待设备重连 (最长{max_wait:.0f}s) ...")
        try:
            if self.ser and self.ser.is_open:
                self.ser.close()
        except Exception:
            pass
        self.ser = None

        t0 = time.time()
        while time.time() - t0 < max_wait:
            time.sleep(1)
            # 检查目标端口是否重新出现
            available = [p.device for p in serial.tools.list_ports.comports()]
            if self.port in available:
                try:
                    self.ser = serial.Serial(self.port, self.baudrate, timeout=1.5)
                    time.sleep(0.5)
                    self.ser.reset_input_buffer()
                    print(f"  已重连: {self.port}")
                    return True
                except Exception:
                    continue
            # 端口号可能变了，尝试自动检测
            new_port = auto_detect_port()
            if new_port:
                try:
                    self.ser = serial.Serial(new_port, self.baudrate, timeout=1.5)
                    time.sleep(0.5)
                    self.ser.reset_input_buffer()
                    self.port = new_port
                    print(f"  已重连: {new_port} (端口已变更)")
                    return True
                except Exception:
                    continue

        print("  重连超时，请手动检查设备")
        return False

    def send(self, cmd: str, wait: float | None = None) -> List[str]:
        """发送命令并返回所有响应行，wait 为 None 时自动匹配"""
        if wait is None:
            key = cmd.split()[0]
            wait = CMD_WAIT.get(key, WAIT_DEFAULT)
            if key == '#GET_DCE' and len(cmd.split()) == 1:
                wait = WAIT_CAN_ALL
            if key == '#ONLINE' and len(cmd.split()) == 1:
                wait = WAIT_CAN_ALL

        if not self.ser or not self.ser.is_open:
            if not self.reconnect():
                return ["(串口未连接)"]

        try:
            if self.ser is None:
                raise ConnectionError("串口未连接")
            self.ser.reset_input_buffer()
            self.ser.write(f"{cmd}\n".encode())
            time.sleep(wait)
            lines = []
            while self.ser.in_waiting:
                line = self.ser.readline().decode(errors='ignore').strip()
                if line:
                    lines.append(line)
            return lines
        except (serial.SerialException, PermissionError, OSError) as e:
            print(f"  串口异常: {e}")
            # 判断是否是重启类命令导致的断开
            cmd_key = cmd.split()[0]
            if cmd_key == '#REBOOT':
                self.reconnect(max_wait=15.0)
                return [f"(设备重启中，已自动重连: {self.port})"]
            else:
                self.reconnect(max_wait=8.0)
                return ["(串口异常，已尝试重连)"]

    def close(self):
        try:
            if self.ser and self.ser.is_open:
                self.ser.close()
        except Exception:
            pass


def print_header(title):
    print(f"\n{'='*60}")
    print(f"  {title}")
    print(f"{'='*60}")


def print_result(test_name, passed, detail=""):
    global _pass_count, _fail_count
    if passed:
        _pass_count += 1
    else:
        _fail_count += 1
    mark = "PASS" if passed else "FAIL"
    color = "\033[92m" if passed else "\033[91m"
    reset = "\033[0m"
    print(f"  [{color}{mark}{reset}] {test_name}")
    if detail:
        for line in detail if isinstance(detail, list) else [detail]:
            print(f"        {line}")


def test_online_detection(t):
    """测试 #ONLINE 在线检测"""
    print_header("1. 在线检测 #ONLINE")

    # 全部节点检测
    resp = t.send("#ONLINE", wait=0.5)
    print_result(
        "#ONLINE (全部节点)",
        len(resp) >= 2 and any("OL" in r or "NL" in r for r in resp),
        resp
    )

    # 单节点检测
    resp = t.send("#ONLINE 1", wait=0.3)
    print_result(
        "#ONLINE 1 (单节点)",
        len(resp) >= 1 and ("OL" in resp[0] or "NL" in resp[0]),
        resp
    )

    # 手爪检测
    resp = t.send("#ONLINE 7", wait=0.3)
    print_result(
        "#ONLINE 7 (手爪)",
        len(resp) >= 1 and ("OL" in resp[0] or "NL" in resp[0]),
        resp
    )

    # 非法节点
    resp = t.send("#ONLINE 9", wait=0.2)
    print_result(
        "#ONLINE 9 (非法节点)",
        len(resp) >= 1 and "error" in resp[0].lower(),
        resp
    )


def test_get_dce(t):
    """测试 #GET_DCE 实时DCE查询"""
    print_header("2. DCE参数查询 #GET_DCE")

    # 全部节点全参数
    resp = t.send("#GET_DCE", wait=1.0)
    has_j_lines = sum(1 for r in resp if r.startswith("J"))
    print_result(
        "#GET_DCE (全部节点全参数)",
        has_j_lines >= 7,  # J1~J7 各两行
        resp[:6] + (["..."] if len(resp) > 6 else [])
    )

    # 单节点全参数
    resp = t.send("#GET_DCE 1", wait=0.5)
    print_result(
        "#GET_DCE 1 (单节点全参数)",
        len(resp) >= 2 and "J1" in resp[0] and "KP:" in resp[1],
        resp
    )

    # 单节点单参数
    resp = t.send("#GET_DCE 1 kp", wait=0.3)
    print_result(
        "#GET_DCE 1 kp (单节点单参数)",
        len(resp) >= 2 and "KP:" in resp[1],
        resp
    )

    # 手爪查询
    resp = t.send("#GET_DCE 7", wait=0.5)
    print_result(
        "#GET_DCE 7 (手爪全参数)",
        len(resp) >= 2 and "J7" in resp[0],
        resp
    )

    # 非法参数
    resp = t.send("#GET_DCE 1 xx", wait=0.2)
    print_result(
        "#GET_DCE 1 xx (非法参数名)",
        len(resp) >= 1 and "error" in resp[0].lower(),
        resp
    )


def test_rgb_modes(t):
    """测试 !RGB_MODE 0-11"""
    print_header("3. RGB模式 !RGB_MODE")

    mode_names = {
        0: "关闭", 1: "红", 2: "橙", 3: "黄", 4: "绿",
        5: "青", 6: "蓝", 7: "紫", 8: "自定义", 9: "彩虹",
        10: "呼吸灯", 11: "自动模式"
    }

    for mode, name in mode_names.items():
        resp = t.send(f"!RGB_MODE {mode}", wait=0.2)
        ok = len(resp) >= 1 and "RGB_MODE OK" in resp[0]
        print_result(f"!RGB_MODE {mode} ({name})", ok, resp)
        time.sleep(0.3)

    # 恢复自动模式
    t.send("!RGB_MODE 11", wait=0.2)

    # 超范围测试
    resp = t.send("!RGB_MODE 12", wait=0.2)
    print_result(
        "!RGB_MODE 12 (超范围拒绝)",
        len(resp) >= 1 and "error" in resp[0].lower(),
        resp
    )


def test_start_online_check(t):
    """测试 !START 工作前在线校验"""
    print_header("4. !START 工作前在线校验")

    resp = t.send("!START", wait=1.0)
    # 要么全在线 "Start OK"，要么有离线 "Start Error: offline=..."
    joined = "\n".join(resp) if resp else ""
    if resp:
        if "Start OK" in joined:
            print_result("!START (全部在线，启动成功)", True, resp)
            # 关闭以便后续测试
            t.send("!CLOSE", wait=1.0)
        elif "Start Error" in joined or "offline=" in joined:
            print_result("!START (有离线，已拒绝)", True, resp)
        else:
            print_result("!START (未知响应)", False, resp)
    else:
        print_result("!START (无响应)", False)


def test_estop_pause_resume(t):
    """测试急停/暂停/恢复（每步等5秒观察RGB灯效）"""
    print_header("5. 急停/暂停/恢复 (每步等待5秒观察灯效)")

    resp = t.send("!STOP", wait=0.3)
    joined = "\n".join(resp) if resp else ""
    print_result(
        "!STOP (急停 -> 红色快闪)",
        ("Stop OK" in joined and "STATE:Stoping" in joined),
        resp
    )
    print("        ... 等待5秒观察急停灯效 ...")
    time.sleep(5)

    resp = t.send("!RESUME", wait=0.3)
    joined = "\n".join(resp) if resp else ""
    print_result(
        "!RESUME (恢复急停 -> 恢复正常)",
        ("Resume OK" in joined and "STATE:Normal" in joined),
        resp
    )
    print("        ... 等待5秒观察恢复灯效 ...")
    time.sleep(5)

    resp = t.send("!PAUSE", wait=0.3)
    joined = "\n".join(resp) if resp else ""
    print_result(
        "!PAUSE (暂停 -> 黄色流水灯)",
        ("Pause OK" in joined and "STATE:Pauseing" in joined),
        resp
    )
    print("        ... 等待5秒观察暂停灯效 ...")
    time.sleep(5)

    resp = t.send("!RESUME", wait=0.3)
    joined = "\n".join(resp) if resp else ""
    print_result(
        "!RESUME (恢复暂停 -> 恢复正常)",
        ("Resume OK" in joined and "STATE:Normal" in joined),
        resp
    )
    print("        ... 等待5秒观察恢复灯效 ...")
    time.sleep(5)


def test_query_commands(t):
    """测试查询类命令 + #GETJPOS 压力测试"""
    print_header("6. 查询命令")

    resp = t.send("#GETJPOS", wait=0.2)
    print_result("#GETJPOS", len(resp) >= 1 and "GetJPos OK" in resp[0], resp)

    resp = t.send("#GETLPOS", wait=0.2)
    print_result("#GETLPOS", len(resp) >= 1 and "GetLPos OK" in resp[0], resp)

    resp = t.send("#GETSPEED", wait=0.2)
    print_result("#GETSPEED", len(resp) >= 1 and "SPEED" in resp[0], resp)

    # #GETJPOS 压力测试：连续发送100次
    print("\n    --- #GETJPOS 压力测试 (100次) ---")
    count = 100
    ok_count = 0
    fail_count = 0
    t0 = time.time()
    for i in range(count):
        resp = t.send("#GETJPOS", wait=0.05)
        if resp and any("GetJPos OK" in r for r in resp):
            ok_count += 1
        else:
            fail_count += 1
    elapsed = time.time() - t0
    rate = count / elapsed if elapsed > 0 else 0
    print_result(
        f"#GETJPOS x{count}: 成功{ok_count} 失败{fail_count} 耗时{elapsed:.1f}s ({rate:.1f}次/s)",
        fail_count == 0
    )


def test_reboot(t):
    """测试 #REBOOT 参数解析 + 单节点重启"""
    print_header("7. #REBOOT 重启测试")

    # 非法节点拒绝
    resp = t.send("#REBOOT 9", wait=0.2)
    print_result(
        "#REBOOT 9 (非法节点拒绝)",
        len(resp) >= 1 and "error" in resp[0].lower(),
        resp
    )

    # 单节点重启（电机1）- 需用户确认
    print("\n    --- 单节点重启测试 ---")
    ans = input("    是否测试 #REBOOT 1 (重启电机1)? [y/N]: ").strip().lower()
    if ans == 'y':
        resp = t.send("#REBOOT 1", wait=0.5)
        print_result(
            "#REBOOT 1 (重启电机1)",
            len(resp) >= 1 and "ok" in resp[0].lower(),
            resp
        )
        print("        ... 等待3秒电机重启 ...")
        time.sleep(3)
        # 重启后验证在线
        resp = t.send("#ONLINE 1", wait=0.5)
        print_result(
            "#ONLINE 1 (重启后在线检测)",
            len(resp) >= 1 and ("OL" in resp[0] or "NL" in resp[0]),
            resp
        )
    else:
        print("    跳过单节点重启测试")

    # 手爪重启
    ans = input("    是否测试 #REBOOT 7 (重启手爪)? [y/N]: ").strip().lower()
    if ans == 'y':
        resp = t.send("#REBOOT 7", wait=0.5)
        print_result(
            "#REBOOT 7 (重启手爪)",
            len(resp) >= 1 and ("ok" in resp[0].lower() or "error" in resp[0].lower()),
            resp
        )
        time.sleep(3)
    else:
        print("    跳过手爪重启测试")


def test_offset(t):
    """测试 #OFFSET_J 参数解析"""
    print_header("8. #OFFSET_J 偏移测试")

    # 非法节点
    resp = t.send("#OFFSET_J 9", wait=0.2)
    print_result(
        "#OFFSET_J 9 (非法节点拒绝)",
        len(resp) >= 1 and "error" in resp[0].lower(),
        resp
    )

    # 无参数
    resp = t.send("#OFFSET_J", wait=0.2)
    print_result(
        "#OFFSET_J (无参数拒绝)",
        len(resp) >= 1 and "error" in resp[0].lower(),
        resp
    )

    # 单节点设置 - 危险操作需确认
    print("\n    --- 偏移设置测试（危险操作）---")
    ans = input("    是否测试 #OFFSET_J 1 (设置J1偏移)? [y/N]: ").strip().lower()
    if ans == 'y':
        resp = t.send("#OFFSET_J 1", wait=0.5)
        print_result(
            "#OFFSET_J 1 (设置J1偏移)",
            len(resp) >= 1 and "ok" in resp[0].lower(),
            resp
        )
    else:
        print("    跳过单节点偏移测试")

    # #OFFSET_J all 全部设置 - 高危操作
    ans = input("    是否测试 #OFFSET_J all (全部偏移+自动重启)? [y/N]: ").strip().lower()
    if ans == 'y':
        print("    !! 执行后所有节点将重启 !!")
        resp = t.send("#OFFSET_J all", wait=2.0)
        print_result(
            "#OFFSET_J all (全部偏移)",
            len(resp) >= 1 and "ok" in resp[0].lower(),
            resp
        )
        print("        ... 等待系统重启 ...")
        time.sleep(5)
    else:
        print("    跳过全部偏移测试")


def interactive_mode(t):
    """交互模式：手动输入命令"""
    print_header("交互模式")
    print("  输入命令直接发送，支持以下快捷操作：")
    print("    help    - 显示命令列表")
    print("    test N  - 运行第N项自动测试 (1-8)")
    print("    all     - 运行全部自动测试")
    print("    stress  - #GETJPOS 压力测试")
    print("    exit/q  - 退出")
    print()

    test_map = {
        '1': ('在线检测', test_online_detection),
        '2': ('DCE查询', test_get_dce),
        '3': ('RGB模式', test_rgb_modes),
        '4': ('!START校验', test_start_online_check),
        '5': ('急停/暂停/恢复', test_estop_pause_resume),
        '6': ('查询命令', test_query_commands),
        '7': ('重启测试', test_reboot),
        '8': ('偏移测试', test_offset),
    }

    while True:
        try:
            cmd = input("  > ").strip()
            if not cmd:
                continue

            if cmd.lower() in ('exit', 'q', 'quit'):
                break
            elif cmd.lower() == 'help':
                print("  可用命令:")
                print("    !START !HOME !CLOSE !STOP !PAUSE !RESUME")
                print("    !RGB_MODE <0-11>")
                print("    !HD_EN !HD_DIS !HD_O !HD_C !HD_POS <val>")
                print("    #ONLINE [1-7]")
                print("    #GET_DCE [1-7 [kp|kv|ki|kd]]")
                print("    #GETJPOS #GETLPOS #GETSPEED #CMDMODE <n>")
                print("    #DCE_KP/KV/KI/KD <n> <val>")
                print("    #REBOOT <0-7>  #OFFSET_J <1-7|all>")
                print("    >j1,j2,j3,j4,j5,j6[,speed]  (关节运动)")
                print("    @x,y,z,a,b,c[,speed]          (笛卡尔运动)")
            elif cmd.lower() == 'all':
                for key in sorted(test_map.keys()):
                    name, func = test_map[key]
                    func(t)
            elif cmd.lower().startswith('test '):
                key = cmd.split()[1] if len(cmd.split()) > 1 else ''
                if key in test_map:
                    name, func = test_map[key]
                    func(t)
                else:
                    print(f"  无效测试编号，可选: {', '.join(sorted(test_map.keys()))}")
            elif cmd.lower() == 'stress':
                test_query_commands(t)
            else:
                resp = t.send(cmd)
                if resp:
                    for line in resp:
                        print(f"    <- {line}")
                else:
                    print("    <- (无响应)")
        except KeyboardInterrupt:
            print("\n")
            break
        except Exception as e:
            print(f"    错误: {e}")


TEST_ITEMS = {
    '1': ('在线检测 #ONLINE',        test_online_detection),
    '2': ('DCE查询 #GET_DCE',        test_get_dce),
    '3': ('RGB模式 !RGB_MODE',       test_rgb_modes),
    '4': ('!START 在线校验',          test_start_online_check),
    '5': ('急停/暂停/恢复 (5s灯效)',  test_estop_pause_resume),
    '6': ('查询+压力测试',            test_query_commands),
    '7': ('重启 #REBOOT',            test_reboot),
    '8': ('偏移 #OFFSET_J',          test_offset),
}


def run_all_tests(t):
    """按顺序执行全部自动测试"""
    for key in sorted(TEST_ITEMS.keys()):
        _, func = TEST_ITEMS[key]
        func(t)
    print_summary()


def print_summary():
    total = _pass_count + _fail_count
    print(f"\n{'='*60}")
    print(f"  测试完成: {total} 项")
    print(f"  \033[92mPASS: {_pass_count}\033[0m  |  \033[91mFAIL: {_fail_count}\033[0m")
    print(f"{'='*60}")


def print_menu():
    print(f"\n{'─'*50}")
    print("  测试菜单:")
    for k in sorted(TEST_ITEMS.keys()):
        print(f"    {k}. {TEST_ITEMS[k][0]}")
    print(f"    {'─'*40}")
    print("    a. 运行全部自动测试")
    print("    i. 交互模式 (手动输入命令)")
    print("    q. 退出")
    print(f"{'─'*50}")


def main():
    # 解析参数: [port] [-i] [test_num]
    args = sys.argv[1:]
    port = None
    run_mode = None  # None=菜单, 'i'=交互, 'a'=全部, '1'-'8'=单项

    for a in args:
        if a.lower() in ('-i', '--interactive'):
            run_mode = 'i'
        elif a.lower() in ('-a', '--all'):
            run_mode = 'a'
        elif a in TEST_ITEMS:
            run_mode = a
        else:
            port = a

    print(f"\n{'#'*60}")
    print(f"  新功能测试 - {time.strftime('%Y-%m-%d %H:%M:%S')}")
    print(f"{'#'*60}")

    t = FirmwareTester(port)

    try:
        # 命令行直接指定模式
        if run_mode == 'i':
            interactive_mode(t)
            return
        elif run_mode == 'a':
            run_all_tests(t)
            return
        elif run_mode in TEST_ITEMS:
            _, func = TEST_ITEMS[run_mode]
            func(t)
            print_summary()
            return

        # 菜单循环
        while True:
            print_menu()
            choice = input("  请选择: ").strip().lower()

            if choice in ('q', 'quit', 'exit'):
                break
            elif choice == 'a':
                run_all_tests(t)
            elif choice == 'i':
                interactive_mode(t)
            elif choice in TEST_ITEMS:
                _, func = TEST_ITEMS[choice]
                func(t)
                print_summary()
            else:
                print("  无效选择，请重试")

    except KeyboardInterrupt:
        print("\n\n用户中断")
    except Exception as e:
        print(f"\n\n测试异常: {e}")
        import traceback; traceback.print_exc()
    finally:
        t.close()
        print("  连接已关闭\n")


if __name__ == "__main__":
    main()
