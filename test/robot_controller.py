#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Dummy Robot PC Controller — 桌面端上位机基础框架

功能：
  - 6 轴滑块可视化控制 + 速度调节
  - 手爪开/关
  - 快捷按钮: START / HOME / E-STOP / DISABLE / PAUSE / RESUME
  - 实时位置显示（自动轮询）
  - 串口终端（手动输入命令）
  - 自动检测串口

设计：
  - RobotSerial: 串口通信基类，可继承复用
  - RobotControllerApp: tkinter GUI，可继承扩展面板

用法:
  python robot_controller.py              # 自动检测
  python robot_controller.py COM12        # 指定端口
"""

import sys
import os
import time
import threading
import tkinter as tk
from tkinter import ttk, messagebox, scrolledtext
import serial
import serial.tools.list_ports
from typing import Optional, List, Callable


# ═══════════════════════════════════════════════════════
#  串口通信层 (可独立继承复用)
# ═══════════════════════════════════════════════════════

class RobotSerial:
    """机械臂串口通信基类"""

    JOINT_LIMITS = [
        (-170, 170),   # J1
        (-71, 71),     # J2
        (28, 180),     # J3
        (-180, 180),   # J4
        (-120, 120),   # J5
        (-720, 720),   # J6
    ]
    DEFAULT_JOINTS = [0, -71, 180, 0, 0, 0]
    DEFAULT_SPEED = 10

    def __init__(self, port: Optional[str] = None, baudrate: int = 115200):
        self.port = port
        self.baudrate = baudrate
        self.ser: Optional[serial.Serial] = None
        self._lock = threading.Lock()
        self._on_receive: Optional[Callable[[str], None]] = None

        if port:
            self.connect(port)

    @staticmethod
    def list_ports() -> list:
        return serial.tools.list_ports.comports()

    @staticmethod
    def auto_detect() -> Optional[str]:
        ports = serial.tools.list_ports.comports()
        keywords = ['STM32', 'STLink', 'Virtual COM', 'USB Serial', 'USB 串行']
        for p in ports:
            if any(k.lower() in p.description.lower() for k in keywords):
                return p.device
        return ports[0].device if ports else None

    def connect(self, port: str) -> bool:
        try:
            self.disconnect()
            self.ser = serial.Serial(port, self.baudrate, timeout=0.3)
            self.port = port
            time.sleep(0.3)
            self.ser.reset_input_buffer()
            return True
        except Exception as e:
            self.ser = None
            print(f"Connect failed: {port} -> {e}")
            return False

    def disconnect(self):
        try:
            if self.ser and self.ser.is_open:
                self.ser.close()
        except Exception:
            pass
        self.ser = None

    @property
    def is_connected(self) -> bool:
        return self.ser is not None and self.ser.is_open

    def send(self, cmd: str, wait: float = 0.1) -> List[str]:
        if not self.is_connected:
            return []
        with self._lock:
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
            except (serial.SerialException, PermissionError, OSError):
                return []

    def send_joint_pos(self, joints: list, speed: float = 10) -> List[str]:
        j = [float(v) for v in joints[:6]]
        cmd = f"&{j[0]},{j[1]},{j[2]},{j[3]},{j[4]},{j[5]},{speed}"
        return self.send(cmd, wait=0.02)

    def get_jpos(self) -> Optional[dict]:
        resp = self.send("#GETJPOS", wait=0.05)
        for line in resp:
            if line.startswith("GetJPos OK "):
                return self._parse_jpos(line)
        return None

    def _parse_jpos(self, line: str) -> Optional[dict]:
        try:
            parts = line[len("GetJPos OK "):].strip().split()
            hand = None
            joint_parts = []
            for p in parts:
                if p == "HAND_VALID:0" or p.startswith(("HAND_REASON:", "J7_RAW:")):
                    continue
                if p.startswith("H:"):
                    hand = int(p.split(":")[1])
                else:
                    joint_parts.append(float(p))
            if len(joint_parts) < 6:
                return None
            return {'joints': joint_parts[:6], 'hand': hand, 'raw': line}
        except (ValueError, IndexError):
            return None

    # Quick commands
    def start(self):    return self.send("!START", wait=5.0)
    def home(self):     return self.send("!HOME", wait=8.0)
    def stop(self):     return self.send("!STOP", wait=0.2)
    def close(self):    return self.send("!CLOSE", wait=5.0)   # 原 !DISABLE 已移除
    def reset(self):    return self.send("!RESET", wait=5.0)
    def pause(self):    return self.send("!PAUSE", wait=0.2)
    def resume(self):   return self.send("!RESUME", wait=0.2)
    def hand_open(self):  return self.send("!HD_O", wait=0.5)
    def hand_close(self): return self.send("!HD_C", wait=0.5)


# ═══════════════════════════════════════════════════════
#  GUI 控制器
# ═══════════════════════════════════════════════════════

class RobotControllerApp:
    """桌面端机械臂控制器 (tkinter)，可继承扩展"""

    BG = '#1a1a2e'
    FG = '#e0e0e0'
    CARD_BG = '#16213e'
    ACCENT = '#5af'
    BTN_COLORS = {
        'green': '#2ecc71', 'blue': '#3498db', 'red': '#e74c3c',
        'gray': '#555', 'orange': '#e67e22', 'teal': '#1abc9c',
    }

    def __init__(self, robot: RobotSerial):
        self.robot = robot
        self.auto_query = False
        self._query_thread = None
        self._running = True

        self.root = tk.Tk()
        self.root.title("Dummy Robot Controller")
        self.root.configure(bg=self.BG)
        self.root.geometry("680x820")
        self.root.minsize(520, 700)

        style = ttk.Style()
        style.theme_use('clam')
        style.configure('Card.TFrame', background=self.CARD_BG)
        style.configure('Dark.TLabel', background=self.CARD_BG, foreground=self.FG, font=('Segoe UI', 10))
        style.configure('Title.TLabel', background=self.CARD_BG, foreground='#fff', font=('Segoe UI', 11, 'bold'))
        style.configure('Val.TLabel', background=self.CARD_BG, foreground=self.ACCENT, font=('Consolas', 10))
        style.configure('Header.TLabel', background=self.BG, foreground='#fff', font=('Segoe UI', 14, 'bold'))

        self.joint_vars = [tk.DoubleVar(value=v) for v in RobotSerial.DEFAULT_JOINTS]
        self.speed_var = tk.StringVar(value=str(RobotSerial.DEFAULT_SPEED))
        self.joint_labels = []
        self.pos_labels = []

        self._build_ui()
        self.root.protocol("WM_DELETE_WINDOW", self._on_close)

    # ── UI 构建 ──

    def _build_ui(self):
        main = tk.Frame(self.root, bg=self.BG)
        main.pack(fill='both', expand=True, padx=12, pady=8)

        # Header
        hdr = tk.Frame(main, bg=self.BG)
        hdr.pack(fill='x', pady=(0, 8))
        tk.Label(hdr, text="Dummy Robot Controller", bg=self.BG, fg='#fff',
                 font=('Segoe UI', 14, 'bold')).pack(side='left')
        self.status_label = tk.Label(hdr, text="● Disconnected", bg=self.BG, fg='#d00',
                                     font=('Segoe UI', 10, 'bold'))
        self.status_label.pack(side='right')

        # Connection bar
        conn_frame = self._card(main)
        tk.Label(conn_frame, text="Port:", bg=self.CARD_BG, fg=self.FG).pack(side='left', padx=(0,4))
        self.port_var = tk.StringVar()
        self.port_combo = ttk.Combobox(conn_frame, textvariable=self.port_var, width=20)
        self.port_combo.pack(side='left')
        self._refresh_ports()
        tk.Button(conn_frame, text="Refresh", command=self._refresh_ports,
                  bg='#444', fg='#fff', bd=0, padx=8).pack(side='left', padx=4)
        tk.Button(conn_frame, text="Connect", command=self._connect_click,
                  bg=self.BTN_COLORS['blue'], fg='#fff', bd=0, padx=12).pack(side='left', padx=4)

        # Quick buttons
        btn_frame = self._card(main)
        for name, color, cmd in [
            ('START', 'green', lambda: self._async_cmd(self.robot.start)),
            ('HOME', 'blue', lambda: self._async_cmd(self.robot.home)),
            ('E-STOP', 'red', lambda: self._async_cmd(self.robot.stop)),
            ('CLOSE', 'gray', lambda: self._async_cmd(self.robot.close)),
            ('PAUSE', 'orange', lambda: self._async_cmd(self.robot.pause)),
            ('RESUME', 'teal', lambda: self._async_cmd(self.robot.resume)),
        ]:
            tk.Button(btn_frame, text=name, bg=self.BTN_COLORS[color], fg='#fff',
                      bd=0, padx=12, pady=4, font=('Segoe UI', 9, 'bold'),
                      command=cmd).pack(side='left', padx=2)

        # Hand control
        hand_frame = self._card(main)
        tk.Label(hand_frame, text="Hand Claw", bg=self.CARD_BG, fg='#fff',
                 font=('Segoe UI', 10, 'bold')).pack(side='left', padx=(0,12))
        tk.Button(hand_frame, text="Open", bg=self.BTN_COLORS['green'], fg='#fff',
                  bd=0, padx=12, command=lambda: self._async_cmd(self.robot.hand_open)).pack(side='left', padx=2)
        tk.Button(hand_frame, text="Close", bg=self.BTN_COLORS['orange'], fg='#fff',
                  bd=0, padx=12, command=lambda: self._async_cmd(self.robot.hand_close)).pack(side='left', padx=2)

        # Position display
        pos_frame = self._card(main)
        pos_header = tk.Frame(pos_frame, bg=self.CARD_BG)
        pos_header.pack(fill='x')
        tk.Label(pos_header, text="Current Position", bg=self.CARD_BG, fg='#fff',
                 font=('Segoe UI', 10, 'bold')).pack(side='left')
        tk.Button(pos_header, text="Query", bg='#444', fg='#fff', bd=0, padx=8,
                  command=self._query_pos).pack(side='right', padx=2)
        self.auto_query_var = tk.BooleanVar(value=False)
        tk.Checkbutton(pos_header, text="Auto 2Hz", variable=self.auto_query_var,
                       bg=self.CARD_BG, fg=self.FG, selectcolor='#333',
                       command=self._toggle_auto_query).pack(side='right', padx=4)

        pos_grid = tk.Frame(pos_frame, bg=self.CARD_BG)
        pos_grid.pack(fill='x', pady=(4,0))
        for i in range(7):
            lbl_name = f"J{i+1}" if i < 6 else "Hand"
            tk.Label(pos_grid, text=f"{lbl_name}:", bg=self.CARD_BG, fg='#888',
                     font=('Segoe UI', 9)).grid(row=0, column=i*2, padx=(4,0))
            val = tk.Label(pos_grid, text="--", bg=self.CARD_BG, fg=self.ACCENT,
                           font=('Consolas', 10))
            val.grid(row=0, column=i*2+1, padx=(0,8))
            self.pos_labels.append(val)

        # Joint sliders
        slider_frame = self._card(main)
        slider_header = tk.Frame(slider_frame, bg=self.CARD_BG)
        slider_header.pack(fill='x')
        tk.Label(slider_header, text="Joint Control", bg=self.CARD_BG, fg='#fff',
                 font=('Segoe UI', 10, 'bold')).pack(side='left')
        tk.Label(slider_header, text="Speed:", bg=self.CARD_BG, fg='#888').pack(side='right', padx=(0,0))
        speed_entry = tk.Entry(slider_header, textvariable=self.speed_var, width=5,
                               bg='#2a2a3e', fg=self.FG, insertbackground=self.FG, bd=1)
        speed_entry.pack(side='right', padx=(0,4))
        tk.Button(slider_header, text="Reset", bg='#444', fg='#fff', bd=0, padx=8,
                  command=self._reset_joints).pack(side='right', padx=4)

        for i, (lo, hi) in enumerate(RobotSerial.JOINT_LIMITS):
            row = tk.Frame(slider_frame, bg=self.CARD_BG)
            row.pack(fill='x', pady=1)
            tk.Label(row, text=f"J{i+1}", bg=self.CARD_BG, fg='#aaa', width=3,
                     font=('Segoe UI', 9, 'bold')).pack(side='left')
            s = tk.Scale(row, from_=lo, to=hi, orient='horizontal',
                         variable=self.joint_vars[i], bg=self.CARD_BG, fg=self.ACCENT,
                         troughcolor='#333', highlightthickness=0, bd=0,
                         sliderrelief='flat', length=350,
                         command=lambda v, idx=i: self._on_slider_change(idx))
            s.pack(side='left', fill='x', expand=True, padx=4)
            val_lbl = tk.Label(row, text=f"{self.joint_vars[i].get():.0f}°",
                               bg=self.CARD_BG, fg=self.ACCENT, width=7,
                               font=('Consolas', 10), anchor='e')
            val_lbl.pack(side='right')
            self.joint_labels.append(val_lbl)

        # Console
        console_frame = self._card(main)
        console_header = tk.Frame(console_frame, bg=self.CARD_BG)
        console_header.pack(fill='x')
        tk.Label(console_header, text="Console", bg=self.CARD_BG, fg='#fff',
                 font=('Segoe UI', 10, 'bold')).pack(side='left')
        tk.Button(console_header, text="Clear", bg='#444', fg='#fff', bd=0, padx=8,
                  command=lambda: self.console.delete('1.0', 'end')).pack(side='right')

        self.console = scrolledtext.ScrolledText(console_frame, height=8,
            bg='#0d0d1a', fg='#4a4', font=('Consolas', 10), insertbackground='#4a4',
            bd=0, wrap='word')
        self.console.pack(fill='both', expand=True, pady=(4,0))

        cmd_row = tk.Frame(console_frame, bg=self.CARD_BG)
        cmd_row.pack(fill='x', pady=(4,0))
        self.cmd_var = tk.StringVar()
        cmd_entry = tk.Entry(cmd_row, textvariable=self.cmd_var, bg='#2a2a3e',
                             fg=self.FG, insertbackground=self.FG, bd=1)
        cmd_entry.pack(side='left', fill='x', expand=True)
        cmd_entry.bind('<Return>', self._send_manual_cmd)
        tk.Button(cmd_row, text="Send", bg=self.BTN_COLORS['blue'], fg='#fff', bd=0,
                  padx=10, command=self._send_manual_cmd).pack(side='right', padx=(4,0))

        # Initial status update
        self._update_status()

    def _card(self, parent) -> tk.Frame:
        f = tk.Frame(parent, bg=self.CARD_BG, padx=10, pady=6,
                     highlightbackground='#333', highlightthickness=1)
        f.pack(fill='x', pady=3)
        return f

    # ── 事件处理 ──

    def _refresh_ports(self):
        ports = RobotSerial.list_ports()
        values = [f"{p.device} - {p.description}" for p in ports]
        self.port_combo['values'] = values
        if values:
            # Try to select current port
            for i, p in enumerate(ports):
                if p.device == self.robot.port:
                    self.port_combo.current(i)
                    return
            self.port_combo.current(0)

    def _connect_click(self):
        sel = self.port_var.get()
        port = sel.split(' - ')[0].strip() if ' - ' in sel else sel.strip()
        if not port:
            return
        self._log(f"> Connecting to {port}...")
        ok = self.robot.connect(port)
        if ok:
            self._log(f"  Connected to {port}")
        else:
            self._log(f"  Connection failed!")
        self._update_status()

    def _update_status(self):
        if self.robot.is_connected:
            self.status_label.config(text=f"● {self.robot.port}", fg='#0a0')
        else:
            self.status_label.config(text="● Disconnected", fg='#d00')

    def _on_slider_change(self, idx):
        val = self.joint_vars[idx].get()
        self.joint_labels[idx].config(text=f"{val:.0f}°")
        self._send_joint_pos()

    def _send_joint_pos(self):
        joints = [v.get() for v in self.joint_vars]
        try:
            speed = float(self.speed_var.get())
        except ValueError:
            speed = RobotSerial.DEFAULT_SPEED
        threading.Thread(target=self.robot.send_joint_pos, args=(joints, speed),
                         daemon=True).start()

    def _reset_joints(self):
        for i, v in enumerate(RobotSerial.DEFAULT_JOINTS):
            self.joint_vars[i].set(v)
            self.joint_labels[i].config(text=f"{v:.0f}°")
        self.speed_var.set(str(RobotSerial.DEFAULT_SPEED))
        joints = list(RobotSerial.DEFAULT_JOINTS)
        threading.Thread(target=self.robot.send_joint_pos,
                         args=(joints, RobotSerial.DEFAULT_SPEED), daemon=True).start()

    def _query_pos(self):
        def _do():
            data = self.robot.get_jpos()
            if data:
                self.root.after(0, self._update_pos_display, data)
        threading.Thread(target=_do, daemon=True).start()

    def _update_pos_display(self, data):
        for i, v in enumerate(data['joints'][:6]):
            self.pos_labels[i].config(text=f"{v:.1f}°")
        self.pos_labels[6].config(text={0: "关", 1: "开", 2: "夹持"}.get(data['hand'], "未就绪"))

    def _toggle_auto_query(self):
        self.auto_query = self.auto_query_var.get()
        if self.auto_query and (self._query_thread is None or not self._query_thread.is_alive()):
            self._query_thread = threading.Thread(target=self._auto_query_loop, daemon=True)
            self._query_thread.start()

    def _auto_query_loop(self):
        while self._running and self.auto_query:
            data = self.robot.get_jpos()
            if data:
                self.root.after(0, self._update_pos_display, data)
            time.sleep(0.5)

    def _send_manual_cmd(self, event=None):
        cmd = self.cmd_var.get().strip()
        if not cmd:
            return
        self._log(f"> {cmd}")
        self.cmd_var.set('')

        def _do():
            resp = self.robot.send(cmd, wait=0.3)
            for line in resp:
                self.root.after(0, self._log, f"  {line}")
        threading.Thread(target=_do, daemon=True).start()

    def _async_cmd(self, func):
        def _do():
            self._log(f"> {func.__name__}...")
            resp = func()
            for line in resp:
                self.root.after(0, self._log, f"  {line}")
            self.root.after(0, self._update_status)
        threading.Thread(target=_do, daemon=True).start()

    def _log(self, text):
        self.console.insert('end', text + '\n')
        self.console.see('end')

    def _on_close(self):
        self._running = False
        self.auto_query = False
        self.robot.disconnect()
        self.root.destroy()

    def run(self):
        self.root.mainloop()


# ═══════════════════════════════════════════════════════
#  入口
# ═══════════════════════════════════════════════════════

def main():
    port = sys.argv[1] if len(sys.argv) > 1 else None
    robot = RobotSerial()

    if port:
        robot.connect(port)
    else:
        auto = RobotSerial.auto_detect()
        if auto:
            robot.connect(auto)

    app = RobotControllerApp(robot)
    app.run()


if __name__ == "__main__":
    main()
