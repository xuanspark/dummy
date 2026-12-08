"""现场双模态实验控制台；按操作者设置的点数执行双循环任务。"""

import argparse
from datetime import datetime
import json
import math
from pathlib import Path
import re
import threading
import time
import tkinter as tk
from tkinter import ttk, messagebox

from live_session import Session
from paper_history import load_progress


HOME = [0, 0, 90, 0, 0, 0]
REST = [0, -75, 180, 0, 0, 0]
TARGETS = [2, 4, 0]
JOINT_LIMITS = (
    (-170.0, 170.0),
    (-75.0, 90.0),
    (35.0, 180.0),
    (-180.0, 180.0),
    (-100.0, 100.0),
    (-180.0, 180.0),
)
HAND_DEFAULT_LIMITS = (-194.38, 0.0)
TASK_SCHEME = "UNIFIED_J1_2_4_0_V1"
TEACH_TASK_SCHEME = "TEACHER_DEFINED_POINTS_V2"
GUI_TASK_SCHEME = "GUI_USER_DEFINED_POINTS_V2"
VERSION = "1.6.2"


class TrialApp:
    optional_hand = False

    def __init__(self, root, folder, history=None):
        self.root = root
        self.folder = folder
        self.history = history or folder
        self.session = Session("COM3", folder / "serial")
        self.lock = threading.RLock()
        self.trial = None
        self.running = False
        self.polling = False
        self.feedback = HOME[:] + [0.0]
        self.last_read_error = None
        self.output = (folder / "trials.jsonl").open("a", encoding="utf-8", buffering=1)
        self.mode = tk.StringVar(value="GUI")
        self.ready = tk.BooleanVar()
        self.released = tk.BooleanVar()
        self.practice = tk.BooleanVar(value=True)
        self.capture_hand = tk.BooleanVar(value=not self.optional_hand)
        self.group_target = tk.IntVar(value=5)
        self.point_target = tk.IntVar(value=3)
        self.session_group_counts = {"GUI": 0, "TEACH": 0}
        self.message = tk.StringVar(value="尚未开始：先勾选现场准备确认，再点【① 开始本组计时】，之后才能保存点位。")
        self.position = tk.StringVar(value="正在读取位置")
        self.entries = [tk.StringVar(value=str(value)) for value in HOME] + [tk.StringVar(value="" if self.optional_hand else "0")]
        self.entry_widgets = []
        self.rating = tk.StringVar()
        self.progress = tk.StringVar()
        self.task_hint = tk.StringVar()
        self.entry_hint = tk.StringVar()
        self.record_hint = tk.StringVar()
        root.title(f"论文现场双模态计时实验 v{VERSION}")
        root.geometry("980x760")
        frame = ttk.Frame(root, padding=22)
        frame.pack(fill="both", expand=True)
        ttk.Label(frame, textvariable=self.task_hint, font=("Microsoft YaHei", 14)).pack(anchor="w")
        ttk.Label(frame, text="这是串口实机实验工具，结果单独标注，不属于ROS到实机链路。", foreground="#555555").pack(anchor="w", pady=8)
        cleanup_hint = "保存点位不运动。实体示教回放或取消后：回REST → 闭合手爪 → 整机失能；下一组先准备回HOME。"
        if self.optional_hand:
            cleanup_hint = "未采集手爪的点不下发开合指令；示教收尾只回REST并保持使能。闭合并失能须单独确认。"
        ttk.Label(frame, text=cleanup_hint, foreground="#a34400", wraplength=910).pack(anchor="w")
        ttk.Label(frame, textvariable=self.progress, foreground="#175e8c", wraplength=910).pack(anchor="w", pady=5)
        ttk.Label(frame, textvariable=self.position, font=("Consolas", 14)).pack(anchor="w", pady=8)
        settings = ttk.Frame(frame)
        settings.pack(fill="x", pady=4)
        ttk.Label(settings, text="本方式目标组数：").pack(side="left")
        ttk.Spinbox(settings, from_=1, to=100, width=6, textvariable=self.group_target).pack(side="left", padx=(2, 16))
        ttk.Label(settings, text="本组记录点数：").pack(side="left")
        ttk.Spinbox(settings, from_=1, to=50, width=6, textvariable=self.point_target).pack(side="left", padx=2)
        modes = ttk.Frame(frame)
        modes.pack(fill="x", pady=10)
        for value, text in [("GUI", "图形界面数值输入"), ("TEACH", "实体拖动采点")]:
            ttk.Radiobutton(modes, text=text, variable=self.mode, value=value).pack(side="left", padx=10)
        ttk.Button(modes, text="准备下一组：使能并回HOME", command=self.prepare).pack(side="left", padx=10)
        ttk.Checkbutton(frame, text="开始前已准备好：示教模式已扶稳；数值输入模式运动区已清空", variable=self.ready).pack(anchor="w")
        ttk.Checkbutton(frame, text="练习组（不计入正式效率统计；熟悉流程后取消勾选，再开始正式组）", variable=self.practice).pack(anchor="w")
        ttk.Button(frame, text="① 开始本组计时（必须先点击）", command=self.start).pack(anchor="w", pady=8)
        fields = ttk.Frame(frame)
        fields.pack(fill="x", pady=10)
        labels = [f"J{index + 1}（°）" for index in range(6)] + ["手爪原始角度（°）"]
        for index, value in enumerate(self.entries):
            ttk.Label(fields, text=labels[index]).grid(row=0, column=index, padx=6)
            if index < 6:
                minimum, maximum = JOINT_LIMITS[index]
                entry = ttk.Spinbox(
                    fields,
                    from_=minimum,
                    to=maximum,
                    increment=0.1,
                    width=11,
                    textvariable=value,
                )
            else:
                entry = ttk.Spinbox(
                    fields,
                    from_=HAND_DEFAULT_LIMITS[0],
                    to=HAND_DEFAULT_LIMITS[1],
                    increment=0.1,
                    width=11,
                    textvariable=value,
                )
            entry.grid(row=1, column=index, padx=8)
            self.entry_widgets.append(entry)
        ttk.Label(frame, textvariable=self.entry_hint, wraplength=910).pack(anchor="w")
        if self.optional_hand:
            ttk.Checkbutton(frame, text="实体示教同时采集手爪角度（默认不采集；仅影响后续保存的点）", variable=self.capture_hand).pack(anchor="w")
        self.record_button = ttk.Button(frame, textvariable=self.record_hint, command=self.record)
        self.record_button.pack(anchor="w", pady=5)
        ttk.Button(frame, text="撤回最后一个点并修改", command=self.undo).pack(anchor="w", pady=5)
        ttk.Button(frame, text="取消本组 / 结束练习（保留记录，再点开始重新计时）", command=self.cancel).pack(anchor="w", pady=5)
        released_text = "已松手、姿态稳定，回放及回REST、手爪闭合全过程区域无人接触"
        if self.optional_hand:
            released_text = "已松手、姿态稳定，回放及回REST全过程区域无人接触；手爪只按已采集目标执行"
        ttk.Checkbutton(frame, text=released_text, variable=self.released).pack(anchor="w", pady=8)
        ttk.Button(frame, text="③ 结束录入并执行两轮（开始运动）", command=self.execute).pack(anchor="w", pady=5)
        ttk.Label(frame, textvariable=self.message, wraplength=910, font=("Microsoft YaHei", 11)).pack(anchor="w", pady=12)
        rating = ttk.Frame(frame)
        rating.pack(fill="x")
        ttk.Label(rating, text="本组主观评价（顺手程度、困难等）：").pack(side="left")
        ttk.Entry(rating, textvariable=self.rating, width=48).pack(side="left")
        ttk.Button(rating, text="保存评价", command=self.review).pack(side="left", padx=8)
        ttk.Label(frame, text="组数和每组点数由现场操作者设置。出现异常先使用实体急停，不要继续点击。所有原始数据自动保存。", wraplength=900).pack(anchor="w", pady=15)
        root.protocol("WM_DELETE_WINDOW", self.close)
        self.mode.trace_add("write", lambda *_: self.update_mode_view())
        self.practice.trace_add("write", lambda *_: self.update_mode_view())
        self.update_mode_view()
        counts, pending = self.refresh_progress()
        if any(count["executed"] for count in counts.values()):
            self.practice.set(False)
        if pending:
            self.trial = dict(pending[0])
            self.message.set("已恢复上一组成功记录，请先填写并保存该组评价，再继续下一组；不会重复执行运动。")
        self.poll()

    def update_mode_view(self):
        if self.mode.get() == "TEACH":
            if self.practice.get():
                self.task_hint.set(f"实体示教练习：自由拖动到{self.point_target.get()}个安全姿态，停稳后逐点保存，两轮回放")
                self.entry_hint.set("练习组允许自定义姿态。扶稳并保持姿态不动后保存；执行或取消前再松手确认。")
            else:
                self.task_hint.set(f"正式实体示教任务：操作者自由拖动到{self.point_target.get()}个安全姿态，两轮回放")
                self.entry_hint.set("正式实体示教按现场实际拖动数据记录；每个姿态停稳后保存，系统不再强制对准固定角度。")
            self.record_hint.set("② 保存当前示教点（不运动；停稳后保存一次）")
            for entry in self.entry_widgets:
                entry.configure(state="readonly")
        else:
            self.task_hint.set(f"图形界面任务：输入{self.point_target.get()}个自定义七通道点位，两轮回放")
            self.entry_hint.set(
                "GUI模式可输入J1～J6和手爪原始角度；每次保存只记录当前输入，不自动改写机械臂位置。"
                "范围：J1[-170,170]、J2[-75,90]、J3[35,180]、J4[-180,180]、J5[-100,100]、J6[-180,180]。"
                "手爪范围按当前标定的OPENED～CLOSED限制。"
            )
            self.record_hint.set("② 保存当前输入点（不运动；保存一次）")
            for entry in self.entry_widgets:
                entry.configure(state="normal")

    def refresh_progress(self):
        counts, pending = load_progress(self.history)
        gui, teach = counts["GUI"], counts["TEACH"]
        complete = gui["reviewed"] + teach["reviewed"]
        self.progress.set(
            f"正式进度：GUI 执行 {gui['executed']}，已评价 {gui['reviewed']}；"
            f"实体示教执行 {teach['executed']}，已评价 {teach['reviewed']}；"
            f"有效完成 {complete}。本次新增 {self.session_group_counts['GUI']} / {self.group_target.get()} 组 GUI，"
            f"{self.session_group_counts['TEACH']} / {self.group_target.get()} 组实体示教；本组目标点数 {self.point_target.get()}。练习不计入。"
        )
        return counts, pending

    def send(self, command, timeout=30):
        with self.lock:
            request = self.session.send(command)
            result = self.session.wait(request, timeout)
            if " Error:" in result:
                raise RuntimeError(result)
            return result

    def read(self):
        result = self.send("#GETJPOS", 5)
        tokens = result.split()
        if len(tokens) < 8:
            raise ValueError("未读取到六轴位置")
        try:
            axes = [float(value) for value in tokens[2:8]]
        except ValueError as error:
            raise ValueError("六轴位置反馈格式无效") from error
        status = self.read_status()
        hand_line = next((line for line in status if line.startswith("HD[7]")), "")
        match = re.search(r"angle=([-+]?\d+(?:\.\d+)?)", hand_line)
        if not match:
            raise ValueError("未读取到手爪原始角度")
        return axes + [float(match.group(1))]

    @staticmethod
    def hand_calibration(status):
        header = next((line for line in status if line.startswith("Status OK")), "")
        closed = re.search(r"CLOSED(?:=|:)([-+]?\d+(?:\.\d+)?)", header)
        opened = re.search(r"OPENED(?:=|:)([-+]?\d+(?:\.\d+)?)", header)
        if not closed or not opened:
            raise ValueError("未读取到手爪开合标定角度")
        closed_angle = float(closed.group(1))
        opened_angle = float(opened.group(1))
        if not math.isfinite(closed_angle) or not math.isfinite(opened_angle) or abs(opened_angle - closed_angle) < 1e-6:
            raise ValueError("手爪开合标定角度无效")
        return closed_angle, opened_angle

    @classmethod
    def hand_percent(cls, raw_angle, status):
        closed_angle, opened_angle = cls.hand_calibration(status)
        percent = (raw_angle - closed_angle) / (opened_angle - closed_angle) * 100.0
        return max(0, min(100, int(round(percent))))

    @classmethod
    def hand_tolerance(cls, status):
        closed_angle, opened_angle = cls.hand_calibration(status)
        return max(0.5, abs(opened_angle - closed_angle) / 100.0 + 0.1)

    @classmethod
    def validate_point(cls, point, status=None):
        if len(point) != 7 or any(not math.isfinite(value) for value in point[:6]):
            raise ValueError("当前点必须包含J1～J6和手爪原始角度共7个有限数字")
        if point[6] is None and not cls.optional_hand:
            raise ValueError("当前点缺少手爪原始角度")
        if point[6] is not None and not math.isfinite(point[6]):
            raise ValueError("手爪原始角度必须为有限数字")
        for index, (minimum, maximum) in enumerate(JOINT_LIMITS):
            value = point[index]
            if value < minimum or value > maximum:
                raise ValueError(f"J{index + 1}超出范围：{minimum:g}°～{maximum:g}°，当前为{value:g}°")
        if point[6] is None:
            return point
        if status is not None:
            closed, opened = cls.hand_calibration(status)
            minimum, maximum = sorted((closed, opened))
        else:
            minimum, maximum = HAND_DEFAULT_LIMITS
        if point[6] < minimum or point[6] > maximum:
            raise ValueError(f"手爪原始角度超出范围：{minimum:g}°～{maximum:g}°，当前为{point[6]:g}°")
        return point

    def read_status(self):
        with self.lock:
            self.send("#STATUS")
            return list(self.session.items[self.session.counter]["lines"])

    @staticmethod
    def check_pose(actual, target):
        if len(actual) < 6 or any(not math.isfinite(value) for value in actual[:6]):
            raise ValueError("位置反馈无效，停止后续动作")
        if max(abs(a-b) for a, b in zip(actual[:6], target[:6])) > 0.5:
            raise ValueError("收尾或准备位置未到位，停止后续动作")

    def finish_teach(self):
        trial = self.trial
        if trial is None:
            raise ValueError("当前没有需要收尾的实验组")
        started = time.perf_counter()
        trial["cleanup_state"] = "running"
        self.log("cleanup_start", trial_id=trial["id"], target=REST, command="!CLOSE")
        self.root.after(0, self.message.set, "正在回REST、闭合手爪并失能，请勿接触机械臂和手爪")
        try:
            self.send("!CLOSE", timeout=90)
            status = self.read_status()
            actual = self.read()
            self.check_pose(actual, REST)
            if not all(any(token in line for line in status) for token in (
                "STATE:NORMAL", "ENABLED:0 HOMED:0 ACTIVE:0 QUEUE:0", "FAULT:none"
            )):
                raise ValueError("收尾状态未通过：需普通状态、整机失能、无任务及无故障")
            trial["cleanup_state"] = "succeeded"
            self.log("cleanup_verified", trial_id=trial["id"], actual=actual, status=status)
        except Exception as error:
            trial["cleanup_state"] = "failed"
            self.log("cleanup_error", trial_id=trial["id"], error=str(error))
            raise
        finally:
            trial["cleanup_s"] = time.perf_counter()-started

    def prepare(self):
        if self.running or self.trial and self.trial["state"] in {"recording", "executing", "failed"}:
            messagebox.showinfo("暂不能准备", "当前组尚未结束或存在异常，请先核对处理。")
            return
        if not messagebox.askyesno("准备下一组", "即将使能并回HOME工作位；失能时会先回REST。请确认已松手，全部运动区域无人接触。是否执行？"):
            return
        self.ready.set(False)
        self.released.set(False)
        def prepare_work():
            status = self.read_status()
            if not all(any(token in line for line in status) for token in (
                "STATE:NORMAL", "ACTIVE:0 QUEUE:0", "FAULT:none"
            )):
                raise ValueError("设备有故障、活动任务或非普通状态，不能自动准备")
            if any("ENABLED:0" in line for line in status):
                self.send("!START", timeout=90)
            elif not any("ENABLED:1" in line for line in status):
                raise ValueError("无法确认使能状态，停止准备")
            self.send("!HOME", timeout=90)
            actual = self.read()
            self.check_pose(actual, HOME)
            status = self.read_status()
            if not all(any(token in line for line in status) for token in (
                "STATE:NORMAL", "ENABLED:1 HOMED:1 ACTIVE:0 QUEUE:0", "FAULT:none"
            )):
                raise ValueError("准备后状态未通过，请核对设备")
            self.log("prepared", actual=actual, status=status)
            self.root.after(0, self.message.set, "已到HOME并保持使能。示教组请重新扶稳，勾选准备确认后再开始计时。")
        self.worker(prepare_work)

    def log(self, event, **values):
        record = dict(event=event, timestamp=datetime.now().astimezone().isoformat(), **values)
        self.output.write(json.dumps(record, ensure_ascii=False) + "\n")

    def worker(self, action):
        if self.running:
            self.message.set("上一操作仍在处理，请等待完成后继续。")
            return
        self.running = True
        def run():
            try:
                action()
            except Exception as error:
                if self.trial and self.trial["state"] in {"recording", "executing"}:
                    self.trial["errors"] += 1
                self.log("error", error=str(error), trial=self.trial)
                self.root.after(0, self.message.set, "未完成：" + str(error))
            finally:
                self.running = False
        threading.Thread(target=run, daemon=True).start()

    def poll(self):
        if not self.running and not self.polling:
            self.polling = True
            def read():
                try:
                    self.feedback = self.read()
                    self.last_read_error = None
                    if self.mode.get() == "TEACH":
                        for field, value in zip(self.entries, self.feedback):
                            field.set(f"{value:g}")
                    self.root.after(0, self.position.set, "当前位置：" + "  ".join(f"J{i+1} {v:.2f}°" for i, v in enumerate(self.feedback)))
                except Exception as error:
                    text = str(error)
                    if text != self.last_read_error:
                        self.last_read_error = text
                        self.root.after(0, self.message.set, "读取位置失败：" + text)
                finally:
                    self.polling = False
            threading.Thread(target=read, daemon=True).start()
        self.root.after(500, self.poll)

    def start(self):
        counts, pending = self.refresh_progress()
        if pending:
            self.trial = dict(pending[0])
            messagebox.showinfo("请先保存评价", "上一组已执行成功，请填写并保存评价后再开始下一组。")
            return
        try:
            group_target = int(self.group_target.get())
            point_target = int(self.point_target.get())
        except (TypeError, ValueError):
            messagebox.showinfo("参数无效", "目标组数和点数必须是正整数")
            return
        if group_target < 1 or point_target < 1:
            messagebox.showinfo("参数无效", "目标组数和点数必须是正整数")
            return
        if not self.practice.get() and self.session_group_counts[self.mode.get()] >= group_target:
            messagebox.showinfo("本次测试已达到目标组数", f"本次已开始 {self.session_group_counts[self.mode.get()]} 组")
            return
        if not self.ready.get():
            messagebox.showinfo("准备确认", "请先确认现场准备状态")
            return
        if self.trial and self.trial["state"] in {"recording", "executing", "failed"}:
            messagebox.showinfo("尚未完成", "当前试验未完成；异常时请联系测试人员核对")
            return
        mode = self.mode.get()
        practice = self.practice.get()
        self.released.set(False)
        def begin():
            current = self.read()
            if max(abs(a-b) for a, b in zip(current[:6], HOME)) > 0.7:
                raise ValueError("开始前需位于HOME附近，请先使用【准备下一组：使能并回HOME】")
            with self.lock:
                self.send("#STATUS")
                lines = self.session.items[self.session.counter]["lines"]
                if not any("STATE:NORMAL" in line for line in lines) or not any(
                    "ENABLED:1 HOMED:1 ACTIVE:0 QUEUE:0" in line for line in lines
                ):
                    raise ValueError("设备未处于空闲已使能工作状态")
            self.trial = dict(id=time.time_ns(), mode=mode, points=[], state="recording",
                              started_monotonic=time.perf_counter(), started_at=datetime.now().astimezone().isoformat(),
                              errors=0, modifications=0, button_steps=1, target_j1=None,
                              source="现场实验控制台", loops=2, speed=5, dwell_ms=0,
                              practice=practice, tool_version=VERSION,
                              task_scheme=GUI_TASK_SCHEME if mode == "GUI" else TEACH_TASK_SCHEME,
                              point_count=point_target, planned_groups=group_target)
            if not practice:
                self.session_group_counts[mode] += 1
            if mode == "TEACH" and practice:
                self.trial["target_j1"] = None
                self.trial["point_policy"] = "custom_feedback"
            elif mode == "TEACH":
                self.trial["target_j1"] = None
                self.trial["point_policy"] = "teacher_defined_feedback"
            else:
                self.trial["point_policy"] = "gui_defined_feedback"
            if mode == "TEACH":
                self.send("!TEACH_ON")
            self.log("start", trial=self.trial)
            if mode == "TEACH" and practice:
                message = "练习实体示教已开始：自由拖动到第1个安全姿态，停稳后点击保存当前示教点。"
            elif mode == "TEACH":
                message = "正式实体示教已开始：自由拖动到第1个安全姿态，停稳后保存实际反馈点。"
            else:
                message = f"{'练习' if practice else '正式'}GUI计时已开始：请输入第1个七通道点位，点击保存；保存时不运动。"
            self.root.after(0, self.message.set, message)
        self.worker(begin)

    def record(self):
        if not self.trial or self.trial["state"] != "recording":
            text = "本次没有保存：请先勾选现场准备确认，再点【① 开始本组计时】。看到计时已开始后，再输入 J1 并保存。"
            self.message.set(text)
            self.log("record_rejected", reason="当前未处于点位录入阶段")
            messagebox.showinfo("尚未开始录入", text)
            return
        values = [value.get() for value in self.entries]
        capture_hand = not self.optional_hand or self.capture_hand.get()
        def capture():
            if self.trial is None:
                raise ValueError("实验组已结束，不能记录点位")
            index = len(self.trial["points"])
            point_count = int(self.trial.get("point_count", 3))
            if index >= point_count:
                raise ValueError("本组点位已齐，可以执行")
            self.trial["button_steps"] += 1
            samples = [self.read() for _ in range(5)] if self.trial["mode"] == "TEACH" else []
            if samples and any(max(row[axis] for row in samples)-min(row[axis] for row in samples) > 0.1 for axis in range(7 if capture_hand else 6)):
                raise ValueError("姿态仍在移动，请保持不动后记录")
            if samples:
                point: list[float | None] = list(samples[-1])
                if self.optional_hand and not capture_hand:
                    point[6] = None
                if len(point) != 7 or any(value is None or not math.isfinite(value) for value in point[:6]) or (point[6] is not None and not math.isfinite(point[6])):
                    raise ValueError("读取到的示教姿态无效，请保持稳定后重试")
            else:
                try:
                    point = [float(value) for value in values[:6]] + [
                        None if self.optional_hand and not values[6].strip() else float(values[6])
                    ]
                except ValueError:
                    raise ValueError("J1～J6和手爪原始角度都请输入数字，不要输入度数符号") from None
                if len(point) != 7 or any(value is None or not math.isfinite(value) for value in point[:6]) or (point[6] is not None and not math.isfinite(point[6])):
                    raise ValueError("当前点必须包含J1～J6和手爪原始角度共7个数字")
            status = self.read_status()
            self.validate_point(point, status)
            self.trial["points"].append(point)
            self.log("point", trial_id=self.trial["id"], index=index, joints_deg=point[:6], hand_raw_deg=point[6], point_deg=point, samples=samples,
                     elapsed_s=time.perf_counter()-self.trial["started_monotonic"])
            remaining = point_count - index - 1
            if self.trial["mode"] == "TEACH":
                next_text = "继续拖动到下一个安全姿态，停稳后再保存。" if remaining else "本组示教点已保存，勾选已松手，再点结束录入并执行两轮。"
            else:
                next_text = "继续输入下一个七通道点位，再点保存。" if remaining else "本组点位已保存，勾选已松手，再点结束录入并执行两轮。"
            text = f"已保存 {index+1}/{point_count} 点（尚未运动）。" + next_text
            self.root.after(0, self.message.set, text)
        self.worker(capture)

    def undo(self):
        if not self.running and self.trial and self.trial["state"] == "recording" and self.trial["points"]:
            self.trial["points"].pop()
            self.trial["modifications"] += 1
            self.trial["button_steps"] += 1
            self.log("undo", trial_id=self.trial["id"])
            self.message.set("已撤回最后一点，请重新录入")

    def execute(self):
        point_count = self.trial.get("point_count", 3) if self.trial else int(self.point_target.get())
        if not self.trial or self.trial["state"] != "recording" or len(self.trial["points"]) != point_count:
            count = len(self.trial["points"]) if self.trial and self.trial["state"] == "recording" else 0
            if self.trial and self.trial.get("mode") == "TEACH":
                text = f"本次没有执行：当前已保存 {count}/{point_count} 点。请先开始实体示教并保存完整点位。" if not count else f"本次没有执行：当前已保存 {count}/{point_count} 点，请继续保存剩余示教点。"
            else:
                text = f"本次没有执行：当前已保存 {count}/{point_count} 点。请先点【① 开始本组计时】，再输入七通道点位。" if not count else f"本次没有执行：当前已保存 {count}/{point_count} 点，请继续保存剩余点位。"
            self.message.set(text)
            self.log("execute_rejected", reason="当前未完成本组点位录入", saved_points=count, point_count=point_count)
            messagebox.showinfo("尚未完成录入", text)
            return
        if not self.released.get():
            messagebox.showinfo("执行前确认", "请松手并确认运动区域无人接触")
            return
        def playback():
            trial = self.trial
            if trial is None:
                raise ValueError("实验组已结束，不能开始回放")
            trial["entry_s"] = time.perf_counter()-trial["started_monotonic"]
            trial["button_steps"] += 1
            trial["state"] = "executing"
            self.root.after(0, self.message.set, "正在执行两轮，请勿触碰机械臂")
            try:
                status = self.read_status()
                for point in trial["points"]:
                    self.validate_point(point, status)
                if trial["mode"] == "TEACH":
                    self.send("!TEACH_OFF")
                trial["hand_reference_state"] = "skipped_not_collected"
                if not self.optional_hand:
                    self.send("!HD_O", timeout=30)
                    trial["hand_reference_state"] = "succeeded"
                    self.log("hand_reference", trial_id=trial["id"], command="!HD_O")
                for loop in range(trial.get("loops", 2)):
                    for index, point in enumerate(trial["points"]):
                        started = time.perf_counter()
                        self.send("&" + ",".join(str(value) for value in point[:6]) + ",5")
                        status = self.read_status()
                        hand_collected = point[6] is not None
                        hand_percent = None
                        if hand_collected:
                            if trial["hand_reference_state"] != "succeeded":
                                self.send("!HD_O", timeout=30)
                                trial["hand_reference_state"] = "succeeded"
                                self.log("hand_reference", trial_id=trial["id"], command="!HD_O", index=index, loop=loop+1)
                                status = self.read_status()
                            hand_percent = self.hand_percent(point[6], status)
                            self.send(f"!HD_POS {hand_percent}", timeout=30)
                        actual = self.read()
                        if len(actual) != 7 or any(not math.isfinite(value) for value in actual):
                            raise ValueError("到位反馈无效，已停止后续发送")
                        joints_error = max(abs(a - b) for a, b in zip(point[:6], actual[:6]))
                        hand_error = abs(point[6] - actual[6]) if hand_collected else None
                        hand_limit = self.hand_tolerance(status) if hand_collected else None
                        error = max(joints_error, hand_error) if hand_error is not None else joints_error
                        self.log("execute_point", trial_id=trial["id"], loop=loop+1, index=index,
                                 target=point, actual=actual, joints_target=point[:6], joints_actual=actual[:6],
                                 hand_target=point[6], hand_actual=actual[6], hand_percent_target=hand_percent,
                                 hand_error_deg=hand_error, hand_tolerance_deg=hand_limit,
                                 hand_action="executed" if hand_collected else "skipped_not_collected",
                                 joints_max_error_deg=joints_error, max_error_deg=error,
                                 elapsed_s=time.perf_counter()-started)
                        if joints_error > 0.5 or (hand_error is not None and hand_limit is not None and hand_error > hand_limit):
                            raise ValueError("到位反馈误差超过允许范围，已停止后续发送")
                trial["playback_state"] = "succeeded"
                trial["total_s"] = time.perf_counter()-trial["started_monotonic"]
                trial["execution_s"] = trial["total_s"]-trial["entry_s"]
                if trial["mode"] == "TEACH":
                    self.finish_teach()
                trial["state"] = "succeeded"
            except Exception:
                trial["state"] = "failed"
                raise
            finally:
                trial.setdefault("total_s", time.perf_counter()-trial["started_monotonic"])
                trial.setdefault("execution_s", trial["total_s"]-trial["entry_s"])
                trial["session_total_s"] = time.perf_counter()-trial["started_monotonic"]
                self.log("result", trial=trial)
                self.root.after(0, self.refresh_progress)
            ending = "已回REST、闭合手爪并失能；下一组先点击准备回HOME。" if trial["mode"] == "TEACH" else "可切换方式开始下一组。"
            if trial.get("cleanup_state") == "rest_holding":
                ending = "已回REST并保持使能，未闭合手爪、未失能；需要失能时请点击单独收尾并确认。"
            self.root.after(0, self.message.set,
                            f"本组完成：录入 {trial['entry_s']:.2f} 秒，录入与回放 {trial['total_s']:.2f} 秒。{ending}请保存评价。")
        self.worker(playback)

    def cancel(self):
        if self.running or not self.trial or self.trial["state"] != "recording":
            return
        if self.trial["mode"] == "TEACH" and not self.released.get():
            messagebox.showinfo("结束示教前确认", "请先松手、确认姿态稳定和运动区域无人接触，再勾选已松手")
            return
        def abort():
            if self.trial is None:
                raise ValueError("实验组已结束，不能重复取消")
            if self.trial["mode"] == "TEACH":
                try:
                    self.send("!TEACH_OFF")
                    self.finish_teach()
                except Exception:
                    self.trial["state"] = "failed"
                    self.log("result", trial=self.trial)
                    raise
            self.trial["state"] = "cancelled"
            self.trial["total_s"] = time.perf_counter()-self.trial["started_monotonic"]
            self.log("cancelled", trial=self.trial, reason="操作者取消本组，原始数据保留，不计入完成组")
            ending = "已回REST并失能；下一组先点击准备回HOME。" if self.trial["mode"] == "TEACH" else "在HOME附近可重新开始计时。"
            if self.trial.get("cleanup_state") == "rest_holding":
                ending = "已回REST并保持使能，未闭合手爪、未失能；需要失能时请点击单独收尾并确认。"
            self.root.after(0, self.message.set, "本组已取消，记录保留。" + ending)
        self.worker(abort)

    def review(self):
        if self.trial and self.trial["state"] == "succeeded" and self.rating.get().strip():
            self.log("review", trial_id=self.trial["id"], review=self.rating.get().strip())
            self.rating.set("")
            counts, pending = self.refresh_progress()
            if pending:
                self.trial = dict(pending[0])
                self.message.set("评价已保存，还有历史成功组待补评价。当前已载入下一条。")
            else:
                next_mode = "实体示教" if counts["GUI"]["reviewed"] > counts["TEACH"]["reviewed"] else "GUI数值输入"
                disabled = self.trial.get("cleanup_state") == "succeeded" or self.trial.get("manual_cleanup_state") == "succeeded"
                ending = "当前已回REST并失能，先点击准备回HOME，再重新确认准备状态。" if disabled else "准备好后点击①开始本组计时。"
                if self.trial.get("cleanup_state") == "rest_holding" and not disabled:
                    ending = "当前在REST保持使能，手爪未自动闭合；下一组先准备回HOME，失能须单独确认收尾。"
                self.message.set(f"评价已保存。下一组建议选择{next_mode}。{ending}")
        else:
            messagebox.showinfo("评价尚未保存", "请先完成本组回放，并输入评价文字。")

    def close(self):
        if self.running or self.polling or self.trial and self.trial["state"] in {"recording", "executing", "failed"}:
            messagebox.showinfo("保持会话", "当前仍在采集或需核对，请先联系测试人员结束")
            return
        self.session.close()
        self.output.close()
        self.root.destroy()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--folder", type=Path, required=True)
    parser.add_argument("--history", type=Path)
    args = parser.parse_args()
    args.folder.mkdir(parents=True, exist_ok=True)
    root = tk.Tk()
    app = TrialApp(root, args.folder, args.history)
    root.mainloop()
