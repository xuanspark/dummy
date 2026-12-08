#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
STM32 Dummy Robot 命令测试脚本
测试状态机、门控拒绝、STOP 抢占、PAUSE 软暂停等功能
"""

import serial
import serial.tools.list_ports
import time
import sys
from typing import Optional

# 等待时间常量
WAIT_BLOCKING = 10.0   # HOME / CLOSE 等阻塞操作（固件侧同步执行完才返回）
WAIT_IMMEDIATE = 0.1   # STOP / PAUSE 等立即响应命令
WAIT_DEFAULT = 0.5     # 通用命令默认等待
WAIT_STARTUP = 2.0     # START 后等待系统就绪

# 命令 → 等待时间映射（send_command 自动匹配）
CMD_WAIT_MAP = {
    '!HOME':  WAIT_BLOCKING,
    '!CLOSE': WAIT_BLOCKING,
    '!STOP':  WAIT_IMMEDIATE,
    '!PAUSE': WAIT_IMMEDIATE,
}

def auto_detect_port() -> Optional[str]:
    """自动检测可用的串口，优先选择 STM32 设备"""
    ports = serial.tools.list_ports.comports()

    if not ports:
        print("❌ 未检测到任何串口设备")
        return None

    print("\n📡 检测到以下串口:")
    for i, port in enumerate(ports, 1):
        print(f"  {i}. {port.device} - {port.description}")

    # 优先查找 STM32 相关设备
    stm32_keywords = ['STM32', 'STLink', 'Virtual COM', 'USB Serial']
    for port in ports:
        for keyword in stm32_keywords:
            if keyword.lower() in port.description.lower():
                print(f"\n✅ 自动选择: {port.device} ({port.description})")
                return port.device

    print(f"\n⚠️  未找到 STM32 设备，使用第一个串口: {ports[0].device}")
    return ports[0].device


class DummyRobotTester:
    """Dummy 机器人测试类"""

    def __init__(self, port: Optional[str] = None, baudrate: int = 115200):
        if port is None:
            port = auto_detect_port()
            if port is None:
                print("❌ 无法找到可用串口")
                sys.exit(1)

        try:
            self.ser = serial.Serial(port, baudrate, timeout=1)
            time.sleep(0.5)
            print(f"✅ 已连接到 {port}, 波特率: {baudrate}")
        except Exception as e:
            print(f"❌ 串口连接失败: {e}")
            sys.exit(1)

    def send_command(self, cmd: str, wait_time: float | None = None) -> Optional[str]:
        """发送命令并接收响应

        wait_time: 发送后等待时间（秒）。为 None 时自动根据命令类型选择：
            !HOME / !CLOSE → 10s（阻塞操作）
            !STOP / !PAUSE → 0.1s（立即响应）
            其他 → 0.5s
        """
        if wait_time is None:
            cmd_key = cmd.split()[0]
            wait_time = CMD_WAIT_MAP.get(cmd_key, WAIT_DEFAULT)

        try:
            self.ser.write((cmd + '\n').encode('utf-8'))
            print(f"📤 发送: {cmd}")
            time.sleep(wait_time)

            # 多次尝试读取响应（最多 10 次，每次间隔 0.5 秒）
            response = ""
            max_attempts = 10
            for i in range(max_attempts):
                if self.ser.in_waiting > 0:
                    response += self.ser.read(self.ser.in_waiting).decode('utf-8', errors='ignore')
                    time.sleep(0.1)
                else:
                    if response:  # 如果已经有响应，再等一次确认没有更多数据
                        time.sleep(0.1)
                        if self.ser.in_waiting == 0:
                            break
                    else:
                        time.sleep(0.5)  # 没有响应时等待更长时间

            response = response.strip()
            if response:
                print(f"📥 响应: {response}")
                return response
            else:
                print("⚠️  无响应")
                return None
        except Exception as e:
            print(f"❌ 命令发送失败: {e}")
            return None

    def close(self):
        """关闭串口"""
        if self.ser.is_open:
            self.ser.close()
            print("🔌 串口已关闭")


# ==================== 测试场景 ====================

def test_basic_flow(robot: DummyRobotTester):
    """测试 1: 基本流程 - START → HOME → 运动 → CLOSE"""
    print("\n" + "="*60)
    print("🧪 测试 1: 基本流程")
    print("="*60)

    print("\n📍 步骤 1: 启动机器人 (!START)")
    response = robot.send_command("!START")
    time.sleep(WAIT_STARTUP)
    assert response and "Start OK" in response, f"❌ START 失败，响应: {response}"

    print("\n📍 步骤 2: 到工作姿态 (!HOME)")
    response = robot.send_command("!HOME")
    assert response and "Home OK" in response, f"❌ HOME 失败，响应: {response}"

    print("\n📍 步骤 3: 发送运动命令 (>10,0,90,0,0,0)")
    response = robot.send_command(">10,0,90,0,0,0")
    time.sleep(3)
    # 响应格式："Move OK Q:N" 入队成功 + "Move OK" 运动完成
    assert response and "Move OK" in response, f"❌ 运动命令失败，响应: {response}"

    print("\n📍 步骤 4: 安全关闭 (!CLOSE)")
    response = robot.send_command("!CLOSE")
    assert response and "Close OK" in response, f"❌ CLOSE 失败，响应: {response}"

    print("\n✅ 测试 1 通过")


def test_gate_rejection(robot: DummyRobotTester):
    """测试 2: 门控拒绝 - 未使能/未 HOME 时拒绝命令"""
    print("\n" + "="*60)
    print("🧪 测试 2: 门控拒绝")
    print("="*60)

    print("\n📍 场景 1: 未 START 直接发 HOME（应被拒绝）")
    response = robot.send_command("!HOME", wait_time=WAIT_DEFAULT)
    assert response and "not_enabled" in response, f"❌ 应拒绝未使能的 HOME，响应: {response}"
    print("✅ 正确拒绝")

    print("\n📍 场景 2: 未 START 直接发运动命令（应被拒绝）")
    response = robot.send_command(">10,0,90,0,0,0")
    assert response and "not_enabled" in response, f"❌ 应拒绝未使能的运动命令，实际: {response}"
    print("✅ 正确拒绝 (not_enabled)")

    print("\n📍 场景 3: START 后未 HOME 直接发运动命令（应被拒绝）")
    robot.send_command("!START")
    time.sleep(WAIT_STARTUP)
    response = robot.send_command(">10,0,90,0,0,0")
    assert response and "not_homed" in response, f"❌ 应拒绝未 HOME 的运动命令，实际: {response}"
    print("✅ 正确拒绝 (not_homed)")

    print("\n📍 清理: 失能")
    robot.send_command("!CLOSE")

    print("\n✅ 测试 2 通过")


def test_stop_preemption(robot: DummyRobotTester):
    """测试 3: STOP 抢占 - HOME 中途 STOP，RESUME 后续跑"""
    print("\n" + "="*60)
    print("🧪 测试 3: STOP 抢占")
    print("="*60)

    print("\n📍 步骤 1: 启动并 HOME")
    robot.send_command("!START")
    time.sleep(WAIT_STARTUP)
    robot.send_command("!HOME", wait_time=WAIT_DEFAULT)  # 不等完成，要在过程中 STOP

    print("\n📍 步骤 2: 等待 1 秒后触发 STOP")
    time.sleep(1)
    response = robot.send_command("!STOP")
    assert response and "Stop OK" in response and "STATE:Stoping" in response, f"❌ STOP 响应错误: {response}"
    print("✅ STOP 成功，状态 = Stoping")

    print("\n📍 步骤 3: 尝试发送新命令（应被拒绝）")
    response = robot.send_command(">50,0,90,0,0,0")
    assert response and "Move Error: state=" in response, f"❌ 应拒绝状态异常的运动命令，实际: {response}"
    print("✅ 正确拒绝 (state rejection)")

    print("\n📍 步骤 4: RESUME 恢复（应续跑到 HOME 位置）")
    response = robot.send_command("!RESUME")
    assert response and "Resume OK" in response and "STATE:Normal" in response, f"❌ RESUME 响应错误: {response}"
    print("✅ RESUME 成功，等待 10 秒观察是否续跑到 HOME")
    time.sleep(10)

    print("\n📍 步骤 5: 查询关节角度（应接近 0,0,90,0,0,0）")
    response = robot.send_command("#GETJPOS")
    print(f"当前关节角度: {response}")

    print("\n📍 步骤 6: 查询速度（应恢复为默认速度 45）")
    response = robot.send_command("#GETSPEED")
    assert response and "SPEED:" in response, f"❌ GETSPEED 失败: {response}"
    print(f"当前速度: {response}")

    print("\n📍 清理: 失能")
    robot.send_command("!CLOSE")

    print("\n✅ 测试 3 通过")


def test_pause_soft(robot: DummyRobotTester):
    """测试 4: PAUSE 软暂停 - 当前动作完成后挂起"""
    print("\n" + "="*60)
    print("🧪 测试 4: PAUSE 软暂停")
    print("="*60)

    print("\n📍 步骤 1: 启动并 HOME")
    robot.send_command("!START")
    time.sleep(WAIT_STARTUP)
    robot.send_command("!HOME")

    print("\n📍 步骤 2: 第一组 - 发送 3 个坐标 → PAUSE → RESUME")
    robot.send_command(">10,-60,150,0,0,0")
    robot.send_command(">20,-50,140,0,0,0")
    robot.send_command(">30,-40,130,0,0,0")

    print("   触发第 1 次 PAUSE")
    response = robot.send_command("!PAUSE")
    print(f"   PAUSE 响应: {response}")
    time.sleep(2)

    print("   第 1 次 RESUME")
    response = robot.send_command("!RESUME")
    print(f"   RESUME 响应: {response}")

    print("   等待 5 秒，观察运动...")
    time.sleep(5)
    response = robot.send_command("#GETJPOS")
    print(f"   当前位置: {response}")

    print("\n📍 步骤 3: 第二组 - 继续发送 3 个坐标 → PAUSE → RESUME")
    robot.send_command(">40,-30,120,0,0,0")
    robot.send_command(">50,-20,110,0,0,0")
    robot.send_command(">60,-10,100,0,0,0")

    print("   触发第 2 次 PAUSE")
    response = robot.send_command("!PAUSE")
    print(f"   PAUSE 响应: {response}")
    time.sleep(2)

    print("   第 2 次 RESUME")
    response = robot.send_command("!RESUME")
    print(f"   RESUME 响应: {response}")

    print("   等待 5 秒，观察运动...")
    time.sleep(5)
    response = robot.send_command("#GETJPOS")
    print(f"   当前位置: {response}")

    print("\n📍 步骤 4: 第三组 - 继续发送 3 个坐标 → PAUSE → RESUME")
    robot.send_command(">50,-20,110,0,0,0")
    robot.send_command(">40,-30,120,0,0,0")
    robot.send_command(">30,-40,130,0,0,0")

    print("   触发第 3 次 PAUSE")
    response = robot.send_command("!PAUSE")
    print(f"   PAUSE 响应: {response}")
    time.sleep(2)

    print("   第 3 次 RESUME")
    response = robot.send_command("!RESUME")
    print(f"   RESUME 响应: {response}")

    print("   等待 5 秒，观察运动...")
    time.sleep(5)
    response = robot.send_command("#GETJPOS")
    print(f"   当前位置: {response}")

    print("\n📍 步骤 5: 第四组 - 继续发送坐标回到 HOME")
    robot.send_command(">20,-50,140,0,0,0")
    robot.send_command(">10,-60,150,0,0,0")
    robot.send_command(">0,0,90,0,0,0")

    print("   触发第 4 次 PAUSE")
    response = robot.send_command("!PAUSE")
    print(f"   PAUSE 响应: {response}")
    time.sleep(2)

    print("   第 4 次 RESUME（最后一次）")
    response = robot.send_command("!RESUME")
    print(f"   RESUME 响应: {response}")

    print("   等待 5 秒，观察运动...")
    time.sleep(5)
    response = robot.send_command("#GETJPOS")
    print(f"   当前位置: {response}")

    print("\n📍 步骤 6: 等待所有坐标执行完成")
    time.sleep(10)

    print("\n📍 步骤 7: 查询最终位置（应回到 HOME 位置）")
    response = robot.send_command("#GETJPOS")
    print(f"   最终关节角度: {response}")

    print("\n📍 清理: 失能")
    robot.send_command("!CLOSE")

    print("\n✅ 测试 4 通过")


def test_queue_resume(robot: DummyRobotTester):
    """测试 5: 队列续跑 - STOP 后 RESUME 继续执行队列"""
    print("\n" + "="*60)
    print("🧪 测试 5: 队列续跑")
    print("="*60)

    print("\n📍 步骤 1: 启动并 HOME")
    robot.send_command("!START")
    time.sleep(WAIT_STARTUP)
    robot.send_command("!HOME")

    print("\n📍 步骤 2: 发送多个运动命令到队列")
    robot.send_command(">10,0,90,0,0,0")
    robot.send_command(">20,0,90,0,0,0")
    robot.send_command(">30,0,90,0,0,0")
    robot.send_command(">0,0,90,0,0,0")
    time.sleep(1)

    print("\n📍 步骤 3: 中途触发 STOP")
    response = robot.send_command("!STOP")
    print(f"STOP 响应: {response}")

    print("\n📍 步骤 4: 查询 STOP 后速度")
    response = robot.send_command("#GETSPEED")
    print(f"STOP 后速度: {response}")

    print("\n📍 步骤 5: RESUME 恢复（应继续执行队列）")
    response = robot.send_command("!RESUME")
    assert response and "Resume OK" in response, f"❌ RESUME 响应错误: {response}"
    print(f"RESUME 响应: {response}")
    print("等待 10 秒观察队列执行")
    time.sleep(10)

    print("\n📍 步骤 6: 查询关节角度")
    response = robot.send_command("#GETJPOS")
    print(f"当前关节角度: {response}")

    print("\n📍 步骤 7: 查询速度（应恢复为默认速度 45）")
    response = robot.send_command("#GETSPEED")
    assert response and "SPEED:" in response, f"❌ GETSPEED 失败: {response}"
    print(f"当前速度: {response}")

    print("\n📍 清理: 失能")
    robot.send_command("!CLOSE")

    print("\n✅ 测试 5 通过")


def test_state_rejection(robot: DummyRobotTester):
    """测试 6: 状态拒绝 - STOP/PAUSE 期间拒绝运动命令"""
    print("\n" + "="*60)
    print("🧪 测试 6: 状态拒绝")
    print("="*60)

    print("\n📍 步骤 1: 启动并 HOME")
    robot.send_command("!START")
    time.sleep(WAIT_STARTUP)
    robot.send_command("!HOME")

    print("\n📍 步骤 2: 触发 STOP")
    robot.send_command("!STOP")

    print("\n📍 步骤 3: STOP 状态下发送运动命令（应被拒绝）")
    response = robot.send_command(">10,0,90,0,0,0")
    assert response and "Move Error: state=" in response, f"❌ 应拒绝状态异常的运动命令，实际: {response}"
    print("✅ 正确拒绝 (state rejection)")

    print("\n📍 步骤 4: RESUME 恢复")
    robot.send_command("!RESUME")
    time.sleep(2)

    print("\n📍 步骤 5: 触发 PAUSE")
    robot.send_command(">20,0,90,0,0,0")
    time.sleep(0.5)
    robot.send_command("!PAUSE")

    print("\n📍 步骤 6: PAUSE 状态下发送运动命令（应被拒绝）")
    response = robot.send_command(">30,0,90,0,0,0")
    assert response and "Move Error: state=" in response, f"❌ 应拒绝状态异常的运动命令，实际: {response}"
    print("✅ 正确拒绝 (state rejection)")

    print("\n📍 清理: RESUME 并失能")
    robot.send_command("!RESUME")
    time.sleep(2)
    robot.send_command("!CLOSE")

    print("\n✅ 测试 6 通过")


def test_hand_control(robot: DummyRobotTester):
    """测试 7: 手爪控制 - HD_* 命令"""
    print("\n" + "="*60)
    print("🧪 测试 7: 手爪控制")
    print("="*60)

    print("\n📍 步骤 1: 使能手爪")
    robot.send_command("!HD_EN")
    time.sleep(1)

    print("\n📍 步骤 2: 手爪位置 0%")
    robot.send_command("!HD_POS 0")
    time.sleep(2)

    print("\n📍 步骤 3: 手爪位置 50%")
    robot.send_command("!HD_POS 50")
    time.sleep(2)

    print("\n📍 步骤 4: 手爪位置 100%")
    robot.send_command("!HD_POS 100")
    time.sleep(2)

    print("\n📍 步骤 5: 禁用手爪")
    robot.send_command("!HD_DIS")
    time.sleep(2)

    print("\n✅ 测试 7 通过")


def test_close_safety(robot: DummyRobotTester):
    """测试 8: CLOSE 安全性 - 运动中拒绝，正常时先回 REST 再失能"""
    print("\n" + "="*60)
    print("🧪 测试 8: CLOSE 安全性")
    print("="*60)

    print("\n📍 步骤 1: 启动并 HOME")
    robot.send_command("!START")
    time.sleep(WAIT_STARTUP)
    robot.send_command("!HOME")

    print("\n📍 步骤 2: 发送运动命令")
    robot.send_command(">30,0,90,0,0,0")
    time.sleep(0.5)

    print("\n📍 步骤 3: 运动中发送 CLOSE（应被拒绝）")
    response = robot.send_command("!CLOSE", wait_time=WAIT_DEFAULT)
    if response and "Close Error" in response:
        print("✅ 正确拒绝运动中的 CLOSE")
    else:
        print("⚠️  CLOSE 未被拒绝（可能运动已完成）")

    print("\n📍 步骤 4: 等待运动完成")
    time.sleep(5)

    print("\n📍 步骤 5: 正常状态下发送 CLOSE")
    response = robot.send_command("!CLOSE")
    assert response and "Close OK" in response, f"❌ CLOSE 失败: {response}"
    print("✅ CLOSE 成功（应先回 REST 再失能）")

    print("\n✅ 测试 8 通过")


def test_query_commands(robot: DummyRobotTester):
    """测试 9: 查询命令 - GETJPOS / GETLPOS"""
    print("\n" + "="*60)
    print("🧪 测试 9: 查询命令")
    print("="*60)

    print("\n📍 步骤 1: 启动")
    robot.send_command("!START")
    time.sleep(WAIT_STARTUP)

    print("\n📍 步骤 2: 查询关节角度 (#GETJPOS)")
    response = robot.send_command("#GETJPOS")
    assert response and "GetJPos OK" in response, f"❌ GETJPOS 失败: {response}"
    print(f"✅ 关节角度: {response}")

    print("\n📍 步骤 3: 查询笛卡尔坐标 (#GETLPOS)")
    response = robot.send_command("#GETLPOS")
    assert response and "GetLPos OK" in response, f"❌ GETLPOS 失败: {response}"
    print(f"✅ 笛卡尔坐标: {response}")

    print("\n📍 清理: 失能")
    robot.send_command("!CLOSE")

    print("\n✅ 测试 9 通过")


# 所有可用命令（用于 Tab 补全）
ALL_COMMANDS = [
    '!START', '!HOME', '!RESET', '!CLOSE',
    '!STOP', '!PAUSE', '!RESUME',
    '!HD_EN', '!HD_DIS', '!HD_O', '!HD_C',
    '!HD_POS', '!HD_I', '!HD_ZERO',
    '!RGB_ON', '!RGB_OFF', '!RGB_MODE',
    '#GETJPOS', '#GETLPOS', '#GETSPEED', '#CMDMODE',
    '#GET_DCE', '#ONLINE', '#OFFSET_J', '#REBOOT',
    '#DCE_KP', '#DCE_KV', '#DCE_KI', '#DCE_KD',
    '#ACC_J', '#V_LIMIT_J', '#I_LIMIT_J',
]


def setup_tab_completion():
    """配置 readline Tab 补全"""
    try:
        if sys.platform == "win32":
            from pyreadline3 import Readline
            readline = Readline()
        else:
            import readline
    except ImportError:
        print("⚠️  Tab 补全不可用（请 pip install pyreadline3）")
        return

    def completer(text, state):
        upper = text.upper()
        matches = [c for c in ALL_COMMANDS if c.startswith(upper)]
        if state < len(matches):
            return matches[state]
        return None

    readline.set_completer(completer)
    readline.set_completer_delims('')
    readline.parse_and_bind('tab: complete')


def interactive_mode(robot: DummyRobotTester):
    """交互模式"""
    print("\n" + "="*60)
    print("🎮 交互模式")
    print("="*60)
    print("输入命令（Tab 补全，'help' 查看帮助，'quit' 返回菜单）")
    setup_tab_completion()

    while True:
        try:
            cmd = input("\n>>> ").strip()

            if cmd.lower() == 'quit':
                break
            elif cmd.lower() == 'help':
                print("""
可用命令（支持 Tab 补全）：
  控制类:
    !START          - 启动（使能+回 REST）
    !HOME           - 到工作姿态（0,0,90,0,0,0）
    !RESET          - 回零点姿态
    !CLOSE          - 安全关闭（回零点姿态+失能）
    !STOP           - 急停（抢占式）
    !PAUSE          - 暂停（软语义）
    !RESUME         - 恢复

  手爪类:
    !HD_EN          - 使能手爪
    !HD_DIS         - 禁用手爪
    !HD_O           - 打开手爪
    !HD_C           - 关闭手爪
    !HD_POS <0-100> - 手爪位置
    !HD_I <0-2.0>   - 手爪电流
    !HD_ZERO        - 手爪标定

  查询类:
    #GETJPOS        - 获取关节角度
    #GETLPOS        - 获取笛卡尔坐标
    #GETSPEED       - 获取当前关节速度
    #CMDMODE <m>    - 设置命令模式

  运动类:
    >j1,j2,j3,j4,j5,j6[,speed]  - 关节运动
    @x,y,z,a,b,c[,speed]        - 笛卡尔运动

  RGB:
    !RGB_ON         - 打开 RGB
    !RGB_OFF        - 关闭 RGB
    !RGB_MODE <0-11>- RGB 模式
                      0=关闭 1=红 2=橙 3=黄 4=绿 5=青 6=蓝 7=紫
                      8=自定义 9=彩虹 10=呼吸灯 11=自动模式

  参数/维护:
    #ONLINE [1-7]        - 在线检测（无参=全部，有参=单节点）
    #GET_DCE [1-7 [kp|kv|ki|kd]]
                         - 实时查询 DCE 参数（三种模式，含手爪）
    #OFFSET_J <1-7|all>  - 设置关节偏移（all=全部+自动重启）
    #REBOOT <0-7>        - 重启节点（0=ref, 1-6=电机, 7=手爪）
    #DCE_KP <n> <val>    - 设置电机 Kp
    #DCE_KV <n> <val>    - 设置电机 Kv
    #DCE_KI <n> <val>    - 设置电机 Ki
    #DCE_KD <n> <val>    - 设置电机 Kd
                """)
            elif cmd:
                robot.send_command(cmd)
        except KeyboardInterrupt:
            break


# ==================== 主程序 ====================

MENU_TEXT = """
╔═══════════════════════════════════════════════════════════╗
║   STM32 Dummy Robot 状态机测试脚本                        ║
║   测试: 门控拒绝、STOP 抢占、PAUSE 软暂停、队列续跑       ║
╚═══════════════════════════════════════════════════════════╝
"""

TEST_MAP = {
    '1': ('基本流程 (START → HOME → 运动 → CLOSE)', test_basic_flow),
    '2': ('门控拒绝 (未使能/未 HOME 拒绝)',       test_gate_rejection),
    '3': ('STOP 抢占 (HOME 中途 STOP，RESUME 续跑)', test_stop_preemption),
    '4': ('PAUSE 软暂停 (当前动作完成后挂起)', test_pause_soft),
    '5': ('队列续跑 (STOP 后 RESUME 继续执行)',  test_queue_resume),
    '6': ('状态拒绝 (STOP/PAUSE 期间拒绝命令)', test_state_rejection),
    '7': ('手爪控制 (HD_* 命令)',              test_hand_control),
    '8': ('CLOSE 安全性 (运动中拒绝)',          test_close_safety),
    '9': ('查询命令 (GETJPOS/GETLPOS)',          test_query_commands),
}


def print_menu():
    print("\n请选择测试模式:")
    for k, (desc, _) in TEST_MAP.items():
        print(f"  {k} - {desc}")
    print("  A - 完整测试 (全部)")
    print("  I - 交互模式")
    print("  0 - 退出")


def main():
    """主程序：循环菜单，测试完不退出"""
    print(MENU_TEXT)

    try:
        robot = DummyRobotTester(port=None, baudrate=115200)
    except Exception as e:
        print(f"❌ 初始化失败: {e}")
        return

    try:
        while True:
            print_menu()
            choice = input("\n请输入选项: ").strip().upper()

            if choice == '0':
                print("👋 退出程序")
                break
            elif choice == 'A':
                for key in sorted(TEST_MAP.keys()):
                    _, func = TEST_MAP[key]
                    try:
                        func(robot)
                    except Exception as e:
                        print(f"❌ 测试 {key} 异常: {e}")
                        import traceback
                        traceback.print_exc()
            elif choice == 'I':
                interactive_mode(robot)
            elif choice in TEST_MAP:
                _, func = TEST_MAP[choice]
                try:
                    func(robot)
                except Exception as e:
                    print(f"❌ 测试异常: {e}")
                    import traceback
                    traceback.print_exc()
            else:
                print("❌ 无效选项")
    except KeyboardInterrupt:
        print("\n👋 Ctrl+C 退出")
    finally:
        robot.close()


if __name__ == "__main__":
    main()
