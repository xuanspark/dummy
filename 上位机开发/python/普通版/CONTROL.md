# 机械臂普通版工作台

版本：`3.0.0`

本版独立包含 Vue 前端、Python 调度器、串口驱动和 SQLite 存储。以下命令从本版根目录执行，前后端各使用一个终端。

## 启动顺序

1. 启动后端：

   ```powershell
   cd backend
   python -m venv .venv
   .\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
   .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8136
   ```

2. 启动前端开发服务器：

   ```powershell
   cd frontend
   npm.cmd ci
   npm.cmd run dev
   ```

3. 打开 `http://127.0.0.1:5177/`。

单进程运行时，先在 `frontend` 执行 `npm.cmd run build`，再从 `backend` 启动服务，自动托管 `frontend/dist`。

## Windows 桌面版

桌面入口需要 WebView2 运行库。先在本版目录构建前端，再使用专属 Python 环境执行：

```powershell
python -m pip install -r backend/requirements-desktop.txt
python backend/desktop.py
```

默认数据目录为 `%LOCALAPPDATA%\T3\python-local`，包含程序库 `teach.db`、串口日志和窗口配置。可用 `T3_DATA_DIR` 指定独立目录。程序绑定本机回环地址，不会自动连接串口。窗口关闭前检查活动任务、排队状态、示教、使能及待复核标记，关闭窗口不会发送回零、急停或失能指令。

从本版根目录执行 `.\build.ps1 -PythonExe 解释器路径`，生成 `artifacts/时间戳/T3普通版.exe`。使用 `-Check` 只预检；已安装依赖、已构建前端时可分别传入 `-SkipInstall`、`-SkipFrontend`。使用 `-OutputDir` 指定输出目录，已有同名程序不会覆盖。

自动化验收可指定 `--headless --port 0`，端口由系统分配，数据目录下的 `ready.json` 提供本次进程号、地址和退出凭据。写入操作应带本机页面的 `Origin`。退出使用 `POST /__desktop/shutdown`，请求头 `x-desktop-token` 取该会话凭据；忙碌时返回 409。

## 普通版边界

- 使用纯 Python 运行核心和 SQLite，不加载 ROS2 工作区。
- 正式入口默认使用串口适配器，连接后先查询状态；运动需要界面显式确认。页面验收使用独立的 `local_simulation` 夹具。
- 软件限位、任务快照和执行记录由后端统一校验和保存。
- 模拟结果不能替代真实机械臂的实机验收、通信延迟或运动误差测量。
- 七节点在线状态、故障节点、反馈年龄和等待命令常驻显示；故障或节点离线时禁用点位回放，可导出故障时的状态、任务和最近日志。
- 拖动示教默认采集手爪开度，各点保留真实目标。回放时按整数百分比比较最新反馈，开度未变不重复下发手爪指令；取消采集的点不执行手爪动作，0仍是有效目标。
- 暂停处理中、已暂停与急停分别显示。继续暂停动作和解除急停分别确认，急停残留任务或队列时不允许恢复；HOME等待期间控制指令独立提交。
- 历史验收见 [双版上位机控制与手爪回放开发验收](../../../开发清单/双版上位机控制与手爪回放开发验收.md) 和 [双版上位机故障诊断开发验收](../../../开发清单/双版上位机故障诊断开发验收.md)。

## 测试

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest tests -q
```
