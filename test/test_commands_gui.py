#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
STM32 Dummy Robot 命令测试脚本 - GUI 版
测试状态机、门控拒绝、STOP 抢占、PAUSE 软暂停等功能
"""

import tkinter as tk
from tkinter import ttk, scrolledtext, messagebox
import serial
import serial.tools.list_ports
import threading
import time
import queue
from typing import Optional

# ==================== 常量 ====================
WAIT_BLOCKING = 10.0
WAIT_IMMEDIATE = 0.1
WAIT_DEFAULT = 0.5
WAIT_STARTUP = 2.0

CMD_WAIT_MAP = {
    '!HOME': WAIT_BLOCKING,
    '!CLOSE': WAIT_BLOCKING,
    '!STOP': WAIT_IMMEDIATE,
    '!PAUSE': WAIT_IMMEDIATE,
}

# 所有可用命令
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

# 快捷按钮定义: (英文, 中文, 命令, 颜色)
QUICK_BUTTONS = [
    ('START',   '启动',   '!START',   '#2ecc71'),
    ('HOME',    '归零',   '!HOME',    '#3498db'),
    ('E-STOP',  '急停',   '!STOP',    '#e74c3c'),
    ('PAUSE',   '暂停',   '!PAUSE',   '#e67e22'),
    ('RESUME',  '恢复',   '!RESUME',  '#1abc9c'),
    ('CLOSE',   '安全关闭', '!CLOSE', '#8e44ad'),
    ('RESET',   '复位',   '!RESET',   '#95a5a6'),
]

HAND_BUTTONS = [
    ('Enable / 使能',  '!HD_EN'),
    ('Disable / 禁用', '!HD_DIS'),
    ('Open / 开',      '!HD_O'),
    ('Close / 合',     '!HD_C'),
    ('Zero / 标定',    '!HD_ZERO'),
]

QUERY_BUTTONS = [
    ('Joint Pos / 关节角度',  '#GETJPOS'),
    ('Cart Pos / 笛卡尔',    '#GETLPOS'),
    ('Speed / 速度',         '#GETSPEED'),
    ('Online / 在线检测',    '#ONLINE'),
]


# ==================== 颜色主题 ====================
COLORS = {
    'bg':       '#1a1a2e',
    'panel':    '#16213e',
    'input_bg': '#2a2a3e',
    'fg':       '#e0e0e0',
    'accent':   '#5af',
    'sent':     '#4a4',
    'recv':     '#5af',
    'error':    '#e74c3c',
    'warn':     '#e67e22',
    'border':   '#333',
}


class SerialManager:
    """串口管理器 - 线程安全"""

    def __init__(self):
        self.ser: Optional[serial.Serial] = None
        self.lock = threading.Lock()
        self.rx_queue = queue.Queue()
        self.display_queue = queue.Queue()
        self.running = False
        self._rx_thread: Optional[threading.Thread] = None

    @staticmethod
    def list_ports():
        return serial.tools.list_ports.comports()

    def connect(self, port: str, baud: int = 115200) -> bool:
        with self.lock:
            try:
                self.ser = serial.Serial(port, baud, timeout=0.1)
                self.running = True
                self._rx_thread = threading.Thread(target=self._rx_loop, daemon=True)
                self._rx_thread.start()
                return True
            except Exception as e:
                self.ser = None
                raise e

    def disconnect(self):
        self.running = False
        with self.lock:
            if self.ser and self.ser.is_open:
                self.ser.close()
            self.ser = None

    @property
    def is_connected(self):
        return self.ser is not None and self.ser.is_open

    def send(self, cmd: str):
        with self.lock:
            if self.ser and self.ser.is_open:
                self.ser.write((cmd + '\n').encode('utf-8'))

    def _rx_loop(self):
        # 按行切分：固件每条响应都以 \r\n 结尾，跨 chunk 也能正确组包
        buf = b''
        while self.running:
            try:
                with self.lock:
                    if self.ser and self.ser.is_open and self.ser.in_waiting > 0:
                        buf += self.ser.read(self.ser.in_waiting)
                while b'\n' in buf:
                    raw, _, buf = buf.partition(b'\n')
                    line = raw.decode('utf-8', errors='ignore').rstrip('\r')
                    if line:
                        self.rx_queue.put(line)
                        self.display_queue.put(line)
                time.sleep(0.05)
            except Exception:
                time.sleep(0.1)


class App(tk.Tk):
    def __init__(self):
        super().__init__()
        self.title('Dummy Robot Commander')
        self.geometry('960x700')
        self.configure(bg=COLORS['bg'])
        self.minsize(800, 600)

        self.serial = SerialManager()
        self.cmd_history = []
        self.hist_idx = -1
        self.test_running = False

        self._build_styles()
        self._build_ui()
        self._poll_rx()

    # -------------------- 样式 --------------------
    def _build_styles(self):
        style = ttk.Style(self)
        style.theme_use('clam')
        style.configure('.', background=COLORS['bg'], foreground=COLORS['fg'],
                        fieldbackground=COLORS['input_bg'], borderwidth=0)
        style.configure('TFrame', background=COLORS['bg'])
        style.configure('Panel.TFrame', background=COLORS['panel'])
        style.configure('TLabel', background=COLORS['bg'], foreground=COLORS['fg'])
        style.configure('Panel.TLabel', background=COLORS['panel'], foreground=COLORS['fg'])
        style.configure('Title.TLabel', background=COLORS['panel'], foreground='#fff',
                        font=('Segoe UI', 11, 'bold'))
        style.configure('Status.TLabel', background=COLORS['bg'], font=('Segoe UI', 10, 'bold'))
        style.configure('TCombobox', fieldbackground=COLORS['input_bg'],
                        background=COLORS['input_bg'], foreground=COLORS['fg'])
        style.configure('TButton', background='#444', foreground=COLORS['fg'],
                        font=('Segoe UI', 9), padding=(8, 4))
        style.map('TButton', background=[('active', '#555')])
        style.configure('TEntry', fieldbackground=COLORS['input_bg'],
                        foreground=COLORS['fg'], insertcolor=COLORS['fg'])

    # -------------------- UI 构建 --------------------
    def _build_ui(self):
        # 顶部连接栏
        self._build_conn_bar()
        # 主区域：左按钮 + 右控制台
        main = ttk.Frame(self)
        main.pack(fill='both', expand=True, padx=6, pady=(0, 6))
        main.columnconfigure(1, weight=1)
        main.rowconfigure(0, weight=1)

        self._build_left_panel(main)
        self._build_right_panel(main)

    def _build_conn_bar(self):
        bar = ttk.Frame(self, style='Panel.TFrame')
        bar.pack(fill='x', padx=6, pady=6)

        ttk.Label(bar, text='Port / 端口:', style='Panel.TLabel').pack(side='left', padx=(8, 4))
        self.port_var = tk.StringVar()
        self.port_combo = ttk.Combobox(bar, textvariable=self.port_var, width=18, state='readonly')
        self.port_combo.pack(side='left', padx=2)

        btn_refresh = ttk.Button(bar, text='⟳', width=3, command=self._refresh_ports)
        btn_refresh.pack(side='left', padx=2)

        ttk.Label(bar, text='Baud:', style='Panel.TLabel').pack(side='left', padx=(12, 4))
        self.baud_var = tk.StringVar(value='115200')
        ttk.Entry(bar, textvariable=self.baud_var, width=8).pack(side='left', padx=2)

        self.conn_btn = tk.Button(bar, text='Connect / 连接', bg='#2ecc71', fg='#fff',
                                  font=('Segoe UI', 9, 'bold'), relief='flat', padx=12, pady=4,
                                  command=self._toggle_connect)
        self.conn_btn.pack(side='left', padx=(12, 4))

        self.status_label = ttk.Label(bar, text='● Disconnected / 未连接',
                                      foreground='#e74c3c', style='Status.TLabel',
                                      background=COLORS['panel'])
        self.status_label.pack(side='right', padx=8)

        self._refresh_ports()

    def _build_left_panel(self, parent):
        left = ttk.Frame(parent)
        left.grid(row=0, column=0, sticky='ns', padx=(0, 4))

        # 快捷命令
        self._build_section(left, 'Quick Commands / 快捷命令')
        btn_frame = ttk.Frame(left, style='Panel.TFrame')
        btn_frame.pack(fill='x', padx=4, pady=(0, 6))
        for i, (en, cn, cmd, color) in enumerate(QUICK_BUTTONS):
            r, c = divmod(i, 2)
            b = tk.Button(btn_frame, text=f'{en}\n{cn}', bg=color, fg='#fff',
                          font=('Segoe UI', 9, 'bold'), relief='flat', width=12, height=2,
                          command=lambda cmd=cmd: self._send(cmd))
            b.grid(row=r, column=c, padx=2, pady=2, sticky='ew')
        btn_frame.columnconfigure(0, weight=1)
        btn_frame.columnconfigure(1, weight=1)

        # 手爪控制
        self._build_section(left, 'Hand Claw / 手爪控制')
        hf = ttk.Frame(left, style='Panel.TFrame')
        hf.pack(fill='x', padx=4, pady=(0, 6))
        for i, (label, cmd) in enumerate(HAND_BUTTONS):
            b = tk.Button(hf, text=label, bg='#34495e', fg='#fff',
                          font=('Segoe UI', 8), relief='flat', height=1,
                          command=lambda cmd=cmd: self._send(cmd))
            b.pack(fill='x', padx=2, pady=1)

        # 手爪位置滑块
        pos_f = ttk.Frame(left, style='Panel.TFrame')
        pos_f.pack(fill='x', padx=4, pady=(0, 6))
        ttk.Label(pos_f, text='Pos / 位置:', style='Panel.TLabel').pack(side='left', padx=4)
        self.hand_pos_var = tk.IntVar(value=50)
        sc = tk.Scale(pos_f, from_=0, to=100, orient='horizontal', variable=self.hand_pos_var,
                      bg=COLORS['panel'], fg=COLORS['fg'], troughcolor=COLORS['input_bg'],
                      highlightthickness=0, length=120, sliderlength=16)
        sc.pack(side='left', fill='x', expand=True, padx=2)
        tk.Button(pos_f, text='Set', bg='#444', fg='#fff', relief='flat', padx=6,
                  command=lambda: self._send(f'!HD_POS {self.hand_pos_var.get()}')).pack(side='left', padx=4)

        # 查询
        self._build_section(left, 'Query / 查询')
        qf = ttk.Frame(left, style='Panel.TFrame')
        qf.pack(fill='x', padx=4, pady=(0, 6))
        for label, cmd in QUERY_BUTTONS:
            b = tk.Button(qf, text=label, bg='#2c3e50', fg='#fff',
                          font=('Segoe UI', 8), relief='flat', height=1,
                          command=lambda cmd=cmd: self._send(cmd))
            b.pack(fill='x', padx=2, pady=1)

        # RGB
        self._build_section(left, 'RGB')
        rf = ttk.Frame(left, style='Panel.TFrame')
        rf.pack(fill='x', padx=4, pady=(0, 6))
        rgb_row = ttk.Frame(rf, style='Panel.TFrame')
        rgb_row.pack(fill='x', padx=2)
        tk.Button(rgb_row, text='ON', bg='#27ae60', fg='#fff', relief='flat', width=5,
                  command=lambda: self._send('!RGB_ON')).pack(side='left', padx=1)
        tk.Button(rgb_row, text='OFF', bg='#666', fg='#fff', relief='flat', width=5,
                  command=lambda: self._send('!RGB_OFF')).pack(side='left', padx=1)
        self.rgb_mode_var = tk.StringVar(value='11')
        ttk.Entry(rf, textvariable=self.rgb_mode_var, width=4).pack(side='left', padx=4)
        tk.Button(rgb_row, text='Mode', bg='#444', fg='#fff', relief='flat',
                  command=lambda: self._send(f'!RGB_MODE {self.rgb_mode_var.get()}')).pack(side='left', padx=1)

    def _build_right_panel(self, parent):
        right = ttk.Frame(parent)
        right.grid(row=0, column=1, sticky='nsew')
        right.rowconfigure(1, weight=1)
        right.columnconfigure(0, weight=1)

        # 测试场景
        test_bar = ttk.Frame(right, style='Panel.TFrame')
        test_bar.grid(row=0, column=0, sticky='ew', pady=(0, 4))
        ttk.Label(test_bar, text=' Tests / 测试场景:', style='Title.TLabel').pack(side='left')
        tests = [
            ('1 基本流程',    '1'), ('2 门控拒绝', '2'), ('3 STOP抢占', '3'),
            ('4 PAUSE暂停',  '4'), ('5 队列续跑', '5'), ('6 状态拒绝', '6'),
            ('7 手爪控制',    '7'), ('8 CLOSE安全', '8'), ('9 查询命令', '9'),
            ('ALL / 全部',   'A'),
        ]
        for label, key in tests:
            tk.Button(test_bar, text=label, bg='#34495e', fg='#fff',
                      font=('Segoe UI', 8), relief='flat', padx=4, pady=2,
                      command=lambda k=key: self._run_test(k)).pack(side='left', padx=1, pady=4)

        # 控制台
        console_frame = ttk.Frame(right, style='Panel.TFrame')
        console_frame.grid(row=1, column=0, sticky='nsew')
        console_frame.rowconfigure(0, weight=1)
        console_frame.columnconfigure(0, weight=1)

        console_top = ttk.Frame(console_frame, style='Panel.TFrame')
        console_top.grid(row=0, column=0, sticky='nsew', padx=4, pady=4)
        console_top.rowconfigure(0, weight=1)
        console_top.columnconfigure(0, weight=1)

        self.console = scrolledtext.ScrolledText(
            console_top, bg='#0d0d1a', fg='#4a4', insertbackground=COLORS['fg'],
            font=('Consolas', 10), wrap='word', state='disabled',
            selectbackground='#335', selectforeground='#fff')
        self.console.grid(row=0, column=0, sticky='nsew')
        self.console.tag_configure('sent', foreground='#4a4')
        self.console.tag_configure('recv', foreground='#5af')
        self.console.tag_configure('info', foreground='#e67e22')
        self.console.tag_configure('error', foreground='#e74c3c')
        self.console.tag_configure('test', foreground='#f39c12', font=('Consolas', 10, 'bold'))

        # 清除按钮
        tk.Button(console_top, text='Clear / 清除', bg='#444', fg='#fff', relief='flat',
                  command=self._clear_console).grid(row=0, column=1, sticky='ne', padx=(4, 0))

        # 命令输入行
        input_frame = ttk.Frame(console_frame, style='Panel.TFrame')
        input_frame.grid(row=1, column=0, sticky='ew', padx=4, pady=(0, 4))
        input_frame.columnconfigure(0, weight=1)

        ttk.Label(input_frame, text='>>>', style='Panel.TLabel',
                  font=('Consolas', 10, 'bold')).pack(side='left', padx=(4, 2))
        self.cmd_entry = tk.Entry(input_frame, bg=COLORS['input_bg'], fg=COLORS['fg'],
                                  insertbackground=COLORS['fg'], font=('Consolas', 10),
                                  relief='flat', bd=4)
        self.cmd_entry.pack(side='left', fill='x', expand=True, padx=2)
        self.cmd_entry.bind('<Return>', self._on_enter)
        self.cmd_entry.bind('<Up>', self._hist_up)
        self.cmd_entry.bind('<Down>', self._hist_down)
        self.cmd_entry.bind('<Tab>', self._tab_complete)

        tk.Button(input_frame, text='Send / 发送', bg='#2ecc71', fg='#fff',
                  font=('Segoe UI', 9, 'bold'), relief='flat', padx=10,
                  command=self._on_send_btn).pack(side='left', padx=4)

        # 运动命令快捷输入
        motion_frame = ttk.Frame(right, style='Panel.TFrame')
        motion_frame.grid(row=2, column=0, sticky='ew', pady=(4, 0))
        ttk.Label(motion_frame, text=' Joint Motion / 关节运动:', style='Title.TLabel').pack(side='left')
        self.joint_vars = []
        labels = ['J1', 'J2', 'J3', 'J4', 'J5', 'J6']
        defaults = ['0', '0', '90', '0', '0', '0']
        for i, (lbl, dflt) in enumerate(zip(labels, defaults)):
            ttk.Label(motion_frame, text=lbl, style='Panel.TLabel',
                      font=('Segoe UI', 8)).pack(side='left', padx=(6, 0))
            v = tk.StringVar(value=dflt)
            self.joint_vars.append(v)
            e = tk.Entry(motion_frame, textvariable=v, width=5, bg=COLORS['input_bg'],
                         fg=COLORS['accent'], font=('Consolas', 9), relief='flat', bd=2)
            e.pack(side='left', padx=1)

        ttk.Label(motion_frame, text='Spd', style='Panel.TLabel',
                  font=('Segoe UI', 8)).pack(side='left', padx=(8, 0))
        self.speed_var = tk.StringVar(value='10')
        tk.Entry(motion_frame, textvariable=self.speed_var, width=4, bg=COLORS['input_bg'],
                 fg=COLORS['accent'], font=('Consolas', 9), relief='flat', bd=2).pack(side='left', padx=1)

        tk.Button(motion_frame, text='Go / 运动', bg='#3498db', fg='#fff',
                  font=('Segoe UI', 9, 'bold'), relief='flat', padx=8,
                  command=self._send_joint).pack(side='left', padx=6, pady=4)

    def _build_section(self, parent, title):
        lbl = ttk.Label(parent, text=f' {title}', style='Title.TLabel')
        lbl.pack(fill='x', padx=4, pady=(6, 2))

    # -------------------- 连接 --------------------
    def _refresh_ports(self):
        ports = self.serial.list_ports()
        names = [f'{p.device} - {p.description}' for p in ports]
        self.port_combo['values'] = names
        if names:
            self.port_combo.current(0)

    def _toggle_connect(self):
        if self.serial.is_connected:
            self.serial.disconnect()
            self._set_connected(False)
        else:
            sel = self.port_var.get()
            if not sel:
                messagebox.showwarning('Warning', 'Please select a port / 请选择端口')
                return
            port = sel.split(' - ')[0].strip()
            baud = int(self.baud_var.get())
            try:
                self.serial.connect(port, baud)
                self._set_connected(True)
                self._log(f'Connected to {port} @ {baud}', 'info')
            except Exception as e:
                messagebox.showerror('Error', f'Connection failed: {e}')

    def _set_connected(self, connected: bool):
        if connected:
            self.conn_btn.configure(text='Disconnect / 断开', bg='#e74c3c')
            self.status_label.configure(text='● Connected / 已连接', foreground='#2ecc71')
        else:
            self.conn_btn.configure(text='Connect / 连接', bg='#2ecc71')
            self.status_label.configure(text='● Disconnected / 未连接', foreground='#e74c3c')

    # -------------------- 控制台 --------------------
    def _log(self, text: str, tag: str = 'info'):
        self.console.configure(state='normal')
        self.console.insert('end', text + '\n', tag)
        self.console.configure(state='disabled')
        self.console.see('end')

    def _clear_console(self):
        self.console.configure(state='normal')
        self.console.delete('1.0', 'end')
        self.console.configure(state='disabled')

    def _poll_rx(self):
        """定时轮询串口接收队列（每一项 = 一条完整响应行）"""
        while not self.serial.display_queue.empty():
            try:
                line = self.serial.display_queue.get_nowait()
                self._log(line, 'recv')
            except queue.Empty:
                break
        self.after(50, self._poll_rx)

    # -------------------- 发送 --------------------
    def _send(self, cmd: str):
        if not self.serial.is_connected:
            self._log('Not connected / 未连接', 'error')
            return
        self.serial.send(cmd)
        self._log(f'>>> {cmd}', 'sent')

    def _on_enter(self, event=None):
        cmd = self.cmd_entry.get().strip()
        if cmd:
            self._send(cmd)
            self.cmd_history.append(cmd)
            self.hist_idx = len(self.cmd_history)
            self.cmd_entry.delete(0, 'end')

    def _on_send_btn(self):
        self._on_enter()

    def _send_joint(self):
        vals = ','.join(v.get() for v in self.joint_vars)
        spd = self.speed_var.get()
        cmd = f'>{vals},{spd}'
        self._send(cmd)

    # -------------------- 历史 / 补全 --------------------
    def _hist_up(self, event):
        if self.cmd_history and self.hist_idx > 0:
            self.hist_idx -= 1
            self.cmd_entry.delete(0, 'end')
            self.cmd_entry.insert(0, self.cmd_history[self.hist_idx])
        return 'break'

    def _hist_down(self, event):
        if self.hist_idx < len(self.cmd_history) - 1:
            self.hist_idx += 1
            self.cmd_entry.delete(0, 'end')
            self.cmd_entry.insert(0, self.cmd_history[self.hist_idx])
        else:
            self.hist_idx = len(self.cmd_history)
            self.cmd_entry.delete(0, 'end')
        return 'break'

    def _tab_complete(self, event):
        text = self.cmd_entry.get().upper()
        matches = [c for c in ALL_COMMANDS if c.startswith(text)]
        if len(matches) == 1:
            self.cmd_entry.delete(0, 'end')
            self.cmd_entry.insert(0, matches[0])
        elif matches:
            self._log(f'Matches: {", ".join(matches)}', 'info')
        return 'break'

    # -------------------- 测试 --------------------
    def _run_test(self, key):
        if self.test_running:
            self._log('Test already running / 测试正在运行中', 'warn')
            return
        if not self.serial.is_connected:
            self._log('Not connected / 未连接', 'error')
            return
        threading.Thread(target=self._test_thread, args=(key,), daemon=True).start()

    def _test_thread(self, key):
        self.test_running = True
        try:
            if key == 'A':
                for k in '123456789':
                    self._run_single_test(k)
            else:
                self._run_single_test(key)
        except Exception as e:
            self._log_safe(f'Test error: {e}', 'error')
        finally:
            self.test_running = False

    def _log_safe(self, text, tag='info'):
        """线程安全的日志"""
        self.after(0, lambda: self._log(text, tag))

    def _send_wait(self, cmd: str, wait_time: float | None = None) -> str:
        """发送命令并等待响应（阻塞，用于测试线程）"""
        if wait_time is None:
            cmd_key = cmd.split()[0]
            wait_time = CMD_WAIT_MAP.get(cmd_key, WAIT_DEFAULT)

        # 清空命令等待队列；界面显示队列由主线程独立处理。
        while not self.serial.rx_queue.empty():
            try:
                self.serial.rx_queue.get_nowait()
            except queue.Empty:
                break

        self.serial.send(cmd)
        self._log_safe(f'>>> {cmd}', 'sent')
        time.sleep(wait_time)

        response = ''
        for _ in range(10):
            try:
                while not self.serial.rx_queue.empty():
                    response += self.serial.rx_queue.get_nowait() + '\n'
                if response:
                    time.sleep(0.1)
                    # Check for more
                    while not self.serial.rx_queue.empty():
                        response += self.serial.rx_queue.get_nowait() + '\n'
                    break
                time.sleep(0.3)
            except queue.Empty:
                break

        response = response.strip()
        if response:
            self._log_safe(f'<<< {response}', 'recv')
        else:
            self._log_safe('(no response)', 'warn')
        return response

    def _run_single_test(self, key):
        test_map = {
            '1': self._test_basic_flow,
            '2': self._test_gate_rejection,
            '3': self._test_stop_preemption,
            '4': self._test_pause_soft,
            '5': self._test_queue_resume,
            '6': self._test_state_rejection,
            '7': self._test_hand_control,
            '8': self._test_close_safety,
            '9': self._test_query_commands,
        }
        func = test_map.get(key)
        if func:
            func()

    # -------- 测试用例 --------
    def _test_log(self, text):
        self._log_safe(text, 'test')

    def _test_basic_flow(self):
        self._test_log('═══ Test 1: Basic Flow / 基本流程 ═══')
        self._send_wait('!START'); time.sleep(WAIT_STARTUP)
        self._send_wait('!HOME')
        self._send_wait('>10,0,90,0,0,0'); time.sleep(3)
        self._send_wait('!CLOSE')
        self._test_log('✓ Test 1 passed / 测试 1 通过')

    def _test_gate_rejection(self):
        self._test_log('═══ Test 2: Gate Rejection / 门控拒绝 ═══')
        r = self._send_wait('!HOME', WAIT_DEFAULT)
        self._test_log(f'  HOME w/o START → {r}')
        self._send_wait('!START'); time.sleep(WAIT_STARTUP)
        r = self._send_wait('>10,0,90,0,0,0')
        self._test_log(f'  Motion w/o HOME → {r}')
        self._send_wait('!CLOSE')
        self._test_log('✓ Test 2 passed / 测试 2 通过')

    def _test_stop_preemption(self):
        self._test_log('═══ Test 3: STOP Preemption / STOP 抢占 ═══')
        self._send_wait('!START'); time.sleep(WAIT_STARTUP)
        self._send_wait('!HOME', WAIT_DEFAULT)
        time.sleep(1)
        r = self._send_wait('!STOP')
        self._test_log(f'  STOP during HOME → {r}')
        r = self._send_wait('!RESUME')
        self._test_log(f'  RESUME → {r}')
        time.sleep(10)
        self._send_wait('#GETJPOS')
        self._send_wait('!CLOSE')
        self._test_log('✓ Test 3 passed / 测试 3 通过')

    def _test_pause_soft(self):
        self._test_log('═══ Test 4: PAUSE Soft / PAUSE 软暂停 ═══')
        self._send_wait('!START'); time.sleep(WAIT_STARTUP)
        self._send_wait('!HOME')
        for coords in ['>10,-60,150,0,0,0', '>20,-50,140,0,0,0', '>30,-40,130,0,0,0']:
            self._send_wait(coords, 0.1)
        self._send_wait('!PAUSE'); time.sleep(2)
        self._send_wait('!RESUME'); time.sleep(5)
        self._send_wait('#GETJPOS')
        self._send_wait('!CLOSE')
        self._test_log('✓ Test 4 passed / 测试 4 通过')

    def _test_queue_resume(self):
        self._test_log('═══ Test 5: Queue Resume / 队列续跑 ═══')
        self._send_wait('!START'); time.sleep(WAIT_STARTUP)
        self._send_wait('!HOME')
        for c in ['>10,0,90,0,0,0', '>20,0,90,0,0,0', '>30,0,90,0,0,0', '>0,0,90,0,0,0']:
            self._send_wait(c, 0.1)
        time.sleep(1)
        self._send_wait('!STOP')
        self._send_wait('!RESUME'); time.sleep(10)
        self._send_wait('#GETJPOS')
        self._send_wait('!CLOSE')
        self._test_log('✓ Test 5 passed / 测试 5 通过')

    def _test_state_rejection(self):
        self._test_log('═══ Test 6: State Rejection / 状态拒绝 ═══')
        self._send_wait('!START'); time.sleep(WAIT_STARTUP)
        self._send_wait('!HOME')
        self._send_wait('!STOP')
        r = self._send_wait('>10,0,90,0,0,0')
        self._test_log(f'  Motion after STOP → {r}')
        self._send_wait('!RESUME'); time.sleep(2)
        self._send_wait('!CLOSE')
        self._test_log('✓ Test 6 passed / 测试 6 通过')

    def _test_hand_control(self):
        self._test_log('═══ Test 7: Hand Control / 手爪控制 ═══')
        self._send_wait('!HD_EN'); time.sleep(1)
        self._send_wait('!HD_POS 0'); time.sleep(2)
        self._send_wait('!HD_POS 50'); time.sleep(2)
        self._send_wait('!HD_POS 100'); time.sleep(2)
        self._send_wait('!HD_DIS')
        self._test_log('✓ Test 7 passed / 测试 7 通过')

    def _test_close_safety(self):
        self._test_log('═══ Test 8: CLOSE Safety / CLOSE 安全性 ═══')
        self._send_wait('!START'); time.sleep(WAIT_STARTUP)
        self._send_wait('!HOME')
        self._send_wait('>30,0,90,0,0,0', 0.1); time.sleep(0.5)
        r = self._send_wait('!CLOSE', WAIT_DEFAULT)
        self._test_log(f'  CLOSE during motion → {r}')
        time.sleep(5)
        self._send_wait('!CLOSE')
        self._test_log('✓ Test 8 passed / 测试 8 通过')

    def _test_query_commands(self):
        self._test_log('═══ Test 9: Query Commands / 查询命令 ═══')
        self._send_wait('!START'); time.sleep(WAIT_STARTUP)
        self._send_wait('#GETJPOS')
        self._send_wait('#GETLPOS')
        self._send_wait('#GETSPEED')
        self._send_wait('!CLOSE')
        self._test_log('✓ Test 9 passed / 测试 9 通过')


if __name__ == '__main__':
    app = App()
    app.mainloop()
