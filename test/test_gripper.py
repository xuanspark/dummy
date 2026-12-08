#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
test_gripper.py —— dummy 手爪"夹住物体"判别端到端测试
======================================================

测试目标：
    验证 35hand 固件 + ref 固件 + ASCII 协议三层联动后，#GETJPOS
    能正确返回三态 H 字段（0=闭合, 1=张开, 2=夹住物体）。

测试流程：
    1. 自动扫描串口，识别 ref 设备
    2. !START 使能机械臂 + 手爪
    3. 空载关爪 → 检查 H:0
    4. 张开 → 检查 H:1
    5. 提示用户放入物体 → 关爪 → 检查 H:2（夹住）
    6. 提示用户取出物体 → 张开 → 检查 H:1
    7. !CLOSE 收尾

依赖：
    pip install pyserial
"""
import sys
import time
import re
import argparse
from typing import Optional, List

try:
    import serial
    import serial.tools.list_ports
except ImportError:
    print("[FATAL] 缺少 pyserial。请: pip install pyserial")
    sys.exit(1)


# -------------------------------- 常量 --------------------------------
BAUD = 115200            # USB CDC 实际不限速，写 115200 即可
DEFAULT_TIMEOUT = 0.3    # 单次读超时（秒）
RESP_WAIT = 1.5          # 等命令响应的最大时长
HAND_SETTLE_SEC = 1.0    # 手爪运动 + 堵转检测稳定时间（>= 300ms 堵转阈值）

# ANSI 颜色（PowerShell / Win Terminal 都支持）
GREEN  = "\x1b[32m"
RED    = "\x1b[31m"
YELLOW = "\x1b[33m"
CYAN   = "\x1b[36m"
DIM    = "\x1b[2m"
BOLD   = "\x1b[1m"
RESET  = "\x1b[0m"


# ------------------------- 串口自动识别 -------------------------------
# dummy ref-core 是复合 USB 设备：
#   - VID:PID = 1209:0D32（Generic ODrive Robotics 段，dummy 沿用）
#   - Interface 0/1 → CDC 虚拟 COM，对应 ASCII 命令通道（本脚本要这个）
#   - Interface 2   → Fibre Native Interface，给 ref_tool 远程协议用，不能写 ASCII
# 现象：开 Native 接口去发 ASCII 会报 PermissionError 13 "设备未发挥作用"
DUMMY_VID_PID = ("1209", "0D32")
NATIVE_KEYWORDS = ("native", "interface 2", "fibre", "fiber")


def _is_dummy_port(p) -> bool:
    """根据 hwid 里的 VID:PID 判定是否 dummy 复合设备的子接口。"""
    hwid = (p.hwid or "").upper()
    return f"VID:PID={DUMMY_VID_PID[0]}:{DUMMY_VID_PID[1]}".upper() in hwid


def _is_native_iface(p) -> bool:
    """描述里包含 Native / Interface 2 等关键字 → 是 Fibre 接口，要避开。"""
    text = ((p.description or "") + " " + (p.product or "")).lower()
    return any(k in text for k in NATIVE_KEYWORDS)


def detect_ref_port() -> Optional[str]:
    """优先按 dummy VID:PID 找复合设备，并排除 Fibre Native 接口；回退到关键字匹配。"""
    all_ports = list(serial.tools.list_ports.comports())

    # 第一轮：VID:PID 匹配 + 排除 Native
    dummy_ports = [p for p in all_ports if _is_dummy_port(p)]
    if dummy_ports:
        cdc_ports = [p for p in dummy_ports if not _is_native_iface(p)]
        skipped = [p for p in dummy_ports if _is_native_iface(p)]
        if skipped:
            for p in skipped:
                print(f"{DIM}[skip] {p.device}: {p.description} (Native/Fibre 接口){RESET}")
        if len(cdc_ports) == 1:
            dev = cdc_ports[0].device
            print(f"{GREEN}[OK] 自动识别 dummy CDC 串口: {dev}{RESET}  ({cdc_ports[0].description})")
            return dev
        if len(cdc_ports) > 1:
            print(f"{YELLOW}[?] 找到多个 dummy CDC 候选:{RESET}")
            for i, p in enumerate(cdc_ports):
                print(f"  [{i}] {p.device}  ({p.description})")
            try:
                idx = int(input(f"输入编号 0..{len(cdc_ports)-1}: ").strip())
                if 0 <= idx < len(cdc_ports):
                    return cdc_ports[idx].device
            except (ValueError, EOFError, KeyboardInterrupt):
                return None

    # 第二轮：列出所有端口让用户选
    print(f"{YELLOW}[WARN] 没有按 VID:PID 1209:0D32 找到 dummy CDC 接口。{RESET}")
    if not all_ports:
        print(f"  {RED}（无可用串口）{RESET}")
        return None
    print(f"{YELLOW}可用端口:{RESET}")
    for i, p in enumerate(all_ports):
        print(f"  [{i}] {p.device}  ({p.description})  [{p.hwid}]")
    try:
        idx = int(input(f"输入编号 0..{len(all_ports)-1}: ").strip())
        if 0 <= idx < len(all_ports):
            return all_ports[idx].device
    except (ValueError, EOFError, KeyboardInterrupt):
        pass
    return None


# ------------------------- 串口对话器 ---------------------------------
class RefClient:
    def __init__(self, port: str, baud: int = BAUD):
        self.ser = serial.Serial(port, baud, timeout=DEFAULT_TIMEOUT)
        time.sleep(0.5)
        self._drain()

    def close(self):
        if self.ser and self.ser.is_open:
            self.ser.close()

    def _drain(self):
        """清空接收缓冲。"""
        try:
            self.ser.reset_input_buffer()
        except Exception:
            pass

    def send(self, cmd: str):
        """发送一条命令，自动加 \\n。"""
        line = cmd.strip() + "\n"
        self.ser.write(line.encode("ascii", errors="replace"))
        self.ser.flush()

    def read_lines(self, max_wait: float = RESP_WAIT) -> List[str]:
        """读 max_wait 秒内的所有完整行（去掉 ~CMD/~END/STATUS 元数据）。"""
        deadline = time.time() + max_wait
        buf = b""
        lines: List[str] = []
        while time.time() < deadline:
            chunk = self.ser.read(256)
            if chunk:
                buf += chunk
                while b"\n" in buf:
                    raw, buf = buf.split(b"\n", 1)
                    line = raw.decode("ascii", errors="replace").strip("\r\n ")
                    if not line:
                        continue
                    # 过滤元数据帧（不打印），但仍保留在 lines 里供调试
                    if line.startswith("~CMD") or line.startswith("~END") or line.startswith("STATUS:"):
                        continue
                    lines.append(line)
            else:
                if lines:
                    # 已收到至少一行响应，再等 100ms 收尾即可
                    deadline = min(deadline, time.time() + 0.1)
        return lines

    def cmd(self, c: str, wait: float = RESP_WAIT) -> List[str]:
        self._drain()
        self.send(c)
        return self.read_lines(wait)


# ------------------------- 解析 H 字段 --------------------------------
H_PATTERN = re.compile(r"\bH:(\d+)\b")


def parse_h(lines: List[str]) -> Optional[int]:
    for line in lines:
        m = H_PATTERN.search(line)
        if m:
            return int(m.group(1))
    return None


def h_label(h: Optional[int]) -> str:
    if h is None:
        return "未知(None)"
    return {0: "完全闭合", 1: "完全张开", 2: "夹住物体"}.get(h, f"未知({h})")


# ------------------------- 测试断言 -----------------------------------
class TestRunner:
    def __init__(self, client: RefClient):
        self.client = client
        self.passed = 0
        self.failed = 0
        self.results: List[tuple] = []

    def step(self, name: str, body):
        print(f"\n{BOLD}{CYAN}── {name} ──{RESET}")
        try:
            ok, detail = body()
        except Exception as e:
            ok, detail = False, f"异常: {e}"
        if ok:
            self.passed += 1
            print(f"  {GREEN}✓ PASS{RESET}  {detail}")
        else:
            self.failed += 1
            print(f"  {RED}✗ FAIL{RESET}  {detail}")
        self.results.append((name, ok, detail))

    def expect_h(self, expected: int, after_cmd: str, settle: float = HAND_SETTLE_SEC):
        def body():
            self.client.cmd(after_cmd, wait=0.6)
            time.sleep(settle)
            lines = self.client.cmd("#GETJPOS", wait=1.0)
            h = parse_h(lines)
            if h is None:
                return False, f"#GETJPOS 未返回 H 字段。原始响应: {lines}"
            if h != expected:
                return False, f"期望 H:{expected}({h_label(expected)})，实际 H:{h}({h_label(h)})"
            return True, f"H:{h}({h_label(h)}) ✓"
        return body

    def summary(self):
        total = self.passed + self.failed
        print(f"\n{BOLD}════════ 测试汇总 ════════{RESET}")
        for name, ok, detail in self.results:
            mark = f"{GREEN}✓{RESET}" if ok else f"{RED}✗{RESET}"
            print(f"  {mark} {name:30s}  {detail}")
        color = GREEN if self.failed == 0 else RED
        print(f"\n{color}{BOLD}通过 {self.passed}/{total}，失败 {self.failed}{RESET}")
        return 0 if self.failed == 0 else 1


# ------------------------- 主流程 -------------------------------------
def wait_user(prompt: str):
    print(f"\n{YELLOW}{BOLD}[手动操作]{RESET} {prompt}")
    try:
        input(f"{DIM}（操作完成后按 Enter 继续）{RESET}")
    except (EOFError, KeyboardInterrupt):
        print(f"\n{RED}用户中断{RESET}")
        sys.exit(2)


def main():
    parser = argparse.ArgumentParser(description="dummy 手爪 H:0/1/2 三态判别端到端测试")
    parser.add_argument("--port", help="指定串口（不给则自动扫描）")
    parser.add_argument("--baud", type=int, default=BAUD)
    parser.add_argument("--non-interactive", action="store_true",
                        help="不等用户放/取物体，仅测空载流程（H:0 + H:1）")
    args = parser.parse_args()

    port = args.port or detect_ref_port()
    if not port:
        print(f"{RED}[FATAL] 没有可用串口，退出。{RESET}")
        sys.exit(1)

    print(f"\n{BOLD}打开 {port} @ {args.baud} ...{RESET}")
    try:
        client = RefClient(port, args.baud)
    except serial.SerialException as e:
        print(f"{RED}[FATAL] 打开串口失败: {e}{RESET}")
        sys.exit(1)

    runner = TestRunner(client)

    try:
        # 0. 心跳确认（任意查询）
        runner.step("0. 心跳 (#GETJPOS)", lambda: (
            (lambda r: (bool(r), "回应: " + (r[0] if r else "（无响应！检查接线/固件）")))
            (client.cmd("#GETJPOS"))
        ))

        # 1. 使能
        runner.step("1. 使能 (!START)", lambda: (
            (lambda r: (any("OK" in l or "ok" in l for l in r) or any("Start" in l for l in r),
                        "回应: " + " | ".join(r) if r else "（无响应）"))
            (client.cmd("!START", wait=3.0))
        ))
        time.sleep(0.5)

        # 2. 空载张开 → H:1
        runner.step("2. 张开 (!HD_O) → 期望 H:1",
                    runner.expect_h(1, "!HD_O"))

        # 3. 空载关爪 → H:0（无物体，完全闭合）
        runner.step("3. 空载关爪 (!HD_C) → 期望 H:0",
                    runner.expect_h(0, "!HD_C"))

        if args.non_interactive:
            print(f"\n{YELLOW}[SKIP]{RESET} --non-interactive 模式，跳过夹物测试")
        else:
            # 4. 用户放物 → 关爪 → H:2（夹住）
            wait_user("先 !HD_O 张开 → 在两爪之间放一个直径 ~1-3 cm 的物体（笔/手指等）")
            client.cmd("!HD_O", wait=0.6)
            time.sleep(HAND_SETTLE_SEC)
            wait_user("放好物体了？")
            # 诊断：先看原始 GetJPos 一次，把 angle 与 H 都打出来便于排查
            client.cmd("!HD_C", wait=0.6)
            time.sleep(HAND_SETTLE_SEC)
            raw = client.cmd("#GETJPOS", wait=1.0)
            print(f"  {DIM}原始响应: {raw[0] if raw else '(空)'}{RESET}")
            h_now = parse_h(raw)
            # 仅校验 H 字段
            def _judge():
                if h_now is None:
                    return False, "无 H 字段"
                if h_now == 2:
                    return True, f"H:2(夹住物体) ✓"
                if h_now == 0:
                    return False, ("H:0(完全闭合) — 手爪真的合拢了。"
                                   "可能：(A) 35hand 固件没烧；"
                                   "(B) EEPROM 残留 enableStallProtect=false（需擦 EEPROM）；"
                                   "(C) 物体太薄被压扁。")
                if h_now == 1:
                    return False, "H:1(完全张开) — !HD_C 命令未执行？"
                return False, f"H:{h_now}(未知)"
            runner.step("4. 夹物关爪 (!HD_C) → 期望 H:2", _judge)

            # 5. 用户取物 → 张开 → H:1
            wait_user("从两爪之间取走物体")
            runner.step("5. 取物张开 (!HD_O) → 期望 H:1",
                        runner.expect_h(1, "!HD_O"))

        # 6. 收尾
        print(f"\n{DIM}收尾: !CLOSE ...{RESET}")
        client.cmd("!CLOSE", wait=3.0)

    finally:
        client.close()
        ret = runner.summary()
        sys.exit(ret)


if __name__ == "__main__":
    main()
