# 机械臂参数调优助手

这是一个独立运行的 Vue 3 + Vite 离线项目，仅限 dummy 仓库项目使用，用于整理机械臂的加速度和 PIDV 参数，并根据现场现象给出保守的调参起点。项目后续可以再合并进主线上位机，不依赖主线项目才能运行。

## 功能范围

- 计算 ACC 对应的固件子步/秒²、目标速度对应的子步/秒、达到目标速度的时间和加速距离。
- 校验并生成 KP、KI、KD、KV 的 `#SETPID` 命令。
- 生成 ACC、SPEED、CURRENT 和 PIDV 的 `#SETLIMIT`、`#SETPID` 调参命令。
- 针对抖动、卡顿、过冲、响应慢、力矩不足、噪声和发热给出保守建议。
- 支持应用建议值、回退上一版本、保存本机记录和导出 JSON。
- 可选调用 OpenAI 兼容 Chat Completions、OpenAI Responses 或 Ollama Chat 接口分析参数。
- AI 请求失败、超时、跨域或返回内容不合格时，会自动切换到本地离线分析。
- 页面底部提供 AI 对话区，可围绕当前节点、硬件、现象和参数连续提问，AI 不可用时自动使用本地回复。

## 硬件映射

- J1～J3 使用 42 电机，40mm 长，配 `mini11-50` 减速机。
- J4 使用 35 电机，28mm 型，配 `mini11-50` 减速机。
- J5～J6 使用 35 电机，28mm 型，配 `mini8-50` 减速机。
- J7 使用 35 电机，28mm 型，不带减速机。

页面中的节点、电机、减速器和减速比通过下拉列表选择，并且会按 J1～J7 的有效硬件组合联动。减速比不会被直接换算成最佳 PID，最终应以实际机械数据和测试结果为准。

基础计算会保留固件命令对应的原始 ACC、SPEED 和 PIDV，同时根据当前下拉组合显示机械端换算结果。ACC 使用固件的 51200 子步/圈和当前减速比换算，关节角加速度为 `ACC × 360 ÷ 减速比`，关节速度和距离使用同一比例换算。PIDV 保留固件定点误差、积分和输出公式，不根据电机型号伪造安全增益。换算值用于离线比较和调参排序，不代表实机测量值。

## 实机参数缓存与建议对比

点击“读取参数”时，程序一次读取并保存 J1～J7 的完整 ACC、SPEED、CURRENT、KP、KI、KD、KV 数据到内存。切换节点时直接取对应缓存，不会重复访问实机。下一次点击“读取参数”才会用新的整批回读替换旧缓存，断开实机后本轮缓存仍可用于离线分析。

分析完成后，AI 或本地规则会自动生成建议值。ACC、SPEED 和 CURRENT 是运动或安全限制参数，自动控制建议优先调整 KP、KI、KD、KV。建议表同时显示实机缓存值、当前表单值、建议值和建议与实机的差异。点击“应用建议”才会写入当前表单，点击“回退”可以恢复应用前的参数，程序不会自动向控制板写入。

AI 对话和 AI 调参分析会同时收到 J1～J7 最近一次回读的参数。当前选择节点通过 `joint` 和 `actualParams` 标识，全部节点的数值位于 `allNodeParams`，没有回读的节点保留为 `null`，AI 不会猜测缺失值。

## 实机读取后端

项目包含独立的 Rust 后端，目录为 `backend/`。后端只允许读取 dummy 实机的状态、运动限制和 PID 参数，不提供任意串口命令，也不会自动写入 `#SETLIMIT` 或 `#SETPID`。

后端默认监听 `127.0.0.1:8190`，串口默认波特率为 `115200`。连接时只接受系统识别出的 USB 串口，读取前会检查设备状态、故障、运行任务、队列和七个节点在线情况。读取结果同时保留配置值、生效值、读取时间、会话号和原始回执。越界 PIDV 只展示并标记提示，不会直接载入调参表单。

串口列表中的 `recognized` 表示系统识别为 USB 串口类型。仓库没有 dummy 实机固定的 VID/PID 标识，因此没有硬编码型号白名单，避免阻断不同批次的真实设备。连接后仍会通过只读状态回执校验设备协议和节点完整性。

启动后端：

```powershell
cargo run --manifest-path backend/Cargo.toml
```

启动前端：

```powershell
npm.cmd run dev -- --host 127.0.0.1 --port 5180
```

开发服务器已经将 `/api` 代理到 `http://127.0.0.1:8190`。如需使用其他地址，可以设置 `VITE_DEVICE_BACKEND_URL`。

只读接口包括 `/api/health`、`/api/device/ports`、`/api/device/connect`、`/api/device/disconnect`、`/api/device/status` 和 `/api/device/parameters`。

后端不可用时，页面继续使用本地计算和本地调参建议。

## 调参边界

默认情况下本项目只运行本地 JavaScript，不连接设备，也不会发起网络请求。启用 AI 后，浏览器会直连配置的接口，只发送硬件、现象和当前参数，不会自动下发硬件命令。症状规则属于启发式建议，不能替代机械阻力、编码器、供电、线缆、电流反馈和温升检查。

## AI 设置

页面右上角的“AI 设置”可以配置常用接口格式。OpenAI 兼容接口填写服务地址，例如 `https://api.openai.com/v1`，也可以直接填写完整的 `/chat/completions`、`/responses` 或 `/api/chat` 地址。配置模型名称后，可以使用“测试连接”检查接口是否能够返回可读文本。调参分析仍要求 AI 返回包含 `next` 或 `changes` 的 JSON。AI 不可用时会自动使用本地规则，并继续生成建议值和实机对比结果。

API 密钥只保存在当前浏览器的 `localStorage`，浏览器直连会使密钥暴露给当前页面。生产环境建议使用后端代理，并在代理侧保存密钥。AI 关闭时完全离线运行，AI 不可用时仍会保留本地调参功能。

涉及疑似失步、堵转或发热时，应先停止连续运行，确认硬件状态后再做单次、可回退的测试。建议一次只修改一组参数，并固定同一段动作进行对比。

## 页面尺寸

桌面端主页面固定为 800×800 像素，页面居中显示且不使用滚动条。

## 本地运行

```powershell
npm.cmd install
npm.cmd run dev -- --host 127.0.0.1 --port 5180
```

生产构建、单元测试和差异检查分别使用：

```powershell
npm.cmd run build
npm.cmd test
git diff --check
```

浏览器内保存的调参记录只保存在当前浏览器的 `localStorage`。需要跨设备保存时，请使用页面的 JSON 导出功能。

## Rust 后端启动

当前 Windows 环境没有安装 MSVC 的 `link.exe`。项目提供了 GNU 工具链启动脚本，脚本会通过 ASCII junction 访问当前仓库，避免 MinGW 工具处理中文路径时失败。

在项目根目录运行：

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start-backend.ps1
```

后端默认监听 `http://127.0.0.1:8190`，可以通过参数指定端口：

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start-backend.ps1 -Port 8190
```

需要发布构建时添加 `-Release` 参数。脚本依赖已安装的 GNU Rust 工具链和 `E:\mingw64\bin`，不需要安装 Visual Studio。
