# ROS 2 机械臂示教工作台

版本：2.2.0。论文范围：ROS 2 通信与调度。

本目录为 Python ROS 2 版。前端、后端、设备协议及 ROS 2 节点均由本目录独立提供。

## 当前实现与边界

- Vue 工作台使用 750×700 像素的五块布局。运动控制页依次显示导航和节点状态、连接和设备控制、运动命令、关节滑条、终端。示教控制页将中间两块替换为程序列表和点位编辑区，其余三块位置不变。
- 本版页面通过 `/ws/status` 订阅设备状态与活动任务，悬停顶栏节点状态区可查看状态通道；断线或3秒无有效推送时HTTP兜底并退避重连，不重发动作。控制操作仍走HTTP，详见 `docs/API.md`。
- SQLite 保存程序、点位、设置、任务快照与执行事件，使用事务保存程序，使用版本号防止覆盖其他修改。
- ROS 2 三节点：`web_gateway`、`task_manager`、`robot_driver`。
- Topic 发布状态；Service 查询限位、切换示教和控制任务；Action 执行单点和整个程序。
- 单程序独占、逐点执行、循环、起始点、点位速度、整体程序速度、暂停、恢复、停止与取消；整体程序速度为 0 时沿用每个点位速度，设置为 1～100 时统一覆盖回放速度。
- 单点录制使用 `!TEACH_ON` / `!TEACH_OFF` 对应的示教状态语义；连续录制、静止过滤暂未实现。
- 拖动示教默认采集手爪，每点完整保存开度。回放按整数百分比比较最新反馈，开度未变不重复动作；取消采集的点不发手爪指令，0为有效目标。
- 暂停处理中、已暂停与急停分别显示，恢复前区分继续动作与解除急停。HOME等待不阻塞独立控制请求，历史记录见 [双版上位机控制与手爪回放开发验收](../../../开发清单/双版上位机控制与手爪回放开发验收.md)。
- 设备驱动支持 `serial` 串口适配器与显式 `simulation` 模拟器。正式启动脚本默认使用串口模式，连接和运动需要界面显式提交；模拟运动不用于评价真实速度、误差或通信时延。
- 顶栏显示七节点状态，悬停节点可查看有效反馈的年龄。终端在有故障快照时提供导出功能。旧版独立模拟服务的验收记录见 [双版上位机故障诊断开发验收](../../../开发清单/双版上位机故障诊断开发验收.md)。

## Windows 桌面版

Windows 桌面程序通过 HTTP 与 WebSocket 转发到已有的 ROS 2 网关，默认地址为 `http://127.0.0.1:8016`。使用不同网关时指定环境变量 `T3_BACKEND_URL`。网关不可达时不会切换到模拟器或本地串口。

在本版目录构建前端并安装 WebView2 运行库后，使用本版 Python 环境执行：

```powershell
python -m pip install -r backend/requirements-desktop.txt
python backend/desktop.py
```

默认桌面数据目录为 `%LOCALAPPDATA%\T3\python-ros\v2.2.0`，可通过 `T3_DATA_DIR` 指定。ROS 程序库由虚拟机上的网关独立保存。桌面窗口关闭前检查设备和任务状态，关闭窗口不停止 ROS 网关。

从本版根目录执行 `.\build.ps1 -PythonExe 解释器路径`，生成 `out/v2.2.0-日期/T3ROS版.exe`。使用 `-Check` 只预检；已安装依赖、已构建前端时可分别传入 `-SkipInstall`、`-SkipFrontend`。使用 `-OutputDir` 指定新的输出目录，已有同名程序不会覆盖。

自动化验收可指定 `--headless --port 0`，端口由系统分配，数据目录下的 `ready.json` 提供本次进程号、地址和退出凭据。写入操作应带本机页面的 `Origin`。退出使用 `POST /__desktop/shutdown`，请求头 `x-desktop-token` 取该会话凭据；忙碌时返回 409。

## 虚拟机运行入口

Windows 和 Linux 均使用 `frontend` 和 `backend`。默认部署根目录为 `/opt/t3/py2`，其他路径可用 `TEACH_ROOT` 和 `TEACH_BACKEND` 指定绝对路径。服务默认监听虚拟机本地 `127.0.0.1:8016`，宿主机可使用端口转发访问。

详细步骤见 `docs/虚拟机部署说明.md`。构建与启动脚本默认使用 Humble，默认 ROS 域为 26，测试使用域 27；DDS 通信限制在虚拟机本机，宿主机通过 HTTP / WebSocket 访问。

```bash
cd "${TEACH_ROOT:-/opt/t3/py2}"
bash scripts/build.sh
bash scripts/verify.sh
bash scripts/run.sh
```

已由 systemd 管理时使用 `systemctl status teach-studio`、`systemctl restart teach-studio`，不要再同时手动启动一份。

## 目录

```text
ros版/
├── frontend/                      # ROS 2 版工作台入口和 Vite 配置
├── backend/
│   ├── app/api/                    # HTTP 接口
│   ├── app/core/store.py           # SQLite
│   ├── app/core/ros_gateway.py     # ROS 2 网关节点
│   ├── app/core/runtime.py         # 自动化测试使用的模拟运行器
│   ├── tests/                     # 业务、HTTP、网关测试
│   ├── data/                      # 本机数据库，不提交
│   ├── robot_link/                # 本版串口设备适配及命令校验
│   └── ros2_ws/src/
│       ├── robot_core/            # 与 ROS 无关的校验与调度核心
│       ├── robot_interfaces/      # msg、srv、action
│       ├── robot_nodes/           # 驱动与调度节点
│       └── robot_tests/           # 实际启动节点的集成测试
├── docs/API.md                    # 接口契约
├── docs/论文实现对应表.md
├── docs/测试结果.md
└── artifacts/                     # 本地测试证据，不提交
```

## 正式运行：统一启动三节点

已验证环境为 Ubuntu 22.04.5 / ROS 2 Humble / 系统 Python 3.10。Jazzy 仍是原设计目标，本轮未在 Jazzy 上运行验证。ROS 2 二进制使用的 Python 必须与启动后端的 Python 一致，不能直接使用当前电脑的 Python 3.13 虚拟环境代替。

下面的 Linux 命令在部署根目录下执行。需要 Node.js 22.12+ 或兼容的 24.x；前端锁文件已提交。

```bash
TEACH_BUILD_FRONTEND=1 bash scripts/build.sh
bash scripts/run.sh
```

浏览器访问 `http://127.0.0.1:8016/`。默认 `TEACH_RUNTIME=ros2_embedded`，后端创建并管理三个 ROS 2 节点，节点之间仍通过真实 Topic、Service、Action 通信。缺少 ROS 2 或消息接口时明确报错，不会自动退回本地模拟。

Windows 下也需要先安装并编译匹配的 ROS 2 环境，在已加载 ROS 2 的终端进入 `backend/ros2_ws` 执行 `colcon build --merge-install`，再加载 `install/local_setup.ps1`，安装后端依赖并启动。Windows ROS 2 构建流程本轮尚未验证。

这里的“统一启动”仅指进程内统一管理三节点，**尚未生成包含 ROS 2 运行库的免安装发行包**。

## 独立节点方式

不要与内嵌模式同时运行同名驱动、调度节点。每个终端都需加载 ROS 2 和工作区环境。

```bash
# 终端一：驱动与调度节点
source scripts/environment.sh
TEACH_DEVICE=simulation ros2 launch robot_nodes simulation.launch.py

# 终端二：Web 网关
TEACH_RUNTIME=ros2 TEACH_DEVICE=simulation TEACH_DB_PATH="$PWD/artifacts/simulation.db" bash scripts/run.sh

# 终端三：观察节点和通信接口
source scripts/environment.sh
ros2 node list
ros2 topic list
ros2 service list
ros2 action list
ros2 topic echo /robot/status

# 终端四：ROS 2 调用 FastAPI 的桥接节点
source scripts/environment.sh
ros2 launch robot_nodes fastapi_bridge.launch.py base_url:=http://127.0.0.1:8016
```

基础版只允许一个网关工作进程和一个数据库写入入口，不要使用 `--workers 2` 或同时启动两个指向同一数据库的网关。

独立节点方式下，FastAPI 使用 `TEACH_RUNTIME=ros2`，由 `simulation.launch.py` 提供驱动和调度节点；`fastapi_bridge` 通过 `/api/health`、`/api/status` 和 `/api/tasks/{id}/control` 验证 ROS 2 到 FastAPI 的通信链路。若后端运行在虚拟机中，将 `base_url` 改为虚拟机可达地址。

## 前端开发与热更新

Python ROS 版 Vite 使用 `5177`，默认将 `/api` 和 `/ws` 转发至 `127.0.0.1:8016`。Python 普通版使用 `5176 → 8136`。后端位于虚拟机时，先核对当前工程对应的转发端口。可以在启动前设置 `T3_BACKEND_URL`，也可以在 `frontend/.env.development.local` 中保存本机开发配置，例如 `T3_BACKEND_URL=http://127.0.0.1:8026`。进程环境变量优先，本机文件不提交，也不改变桌面程序的默认网关。

```bash
cd frontend
npm run dev
```

Windows PowerShell 使用 `npm.cmd run dev`。浏览器访问 `http://127.0.0.1:5177/`，保存页面文件后热更新。

本版前端独立构建，离线演示界面和其他版本不参与运行。

## 测试

本机软件测试使用全新的临时 SQLite 文件，不连接机械臂，不删除用户数据库。

```powershell
# 在 ros版 下执行
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements-dev.txt -e backend/ros2_ws/src/robot_core -e backend
.\.venv\Scripts\python.exe -m pytest backend/tests -q --junitxml=artifacts/unit-results.xml
```

实际 ROS 2 集成测试需在构建并加载工作区后执行：

```bash
bash scripts/verify.sh
```

`robot_tests` 使用独立测试域启动驱动与调度进程；网关测试验证内嵌三节点的 HTTP 到 Action 链路。缺少 `rclpy` 时，网关集成测试明确跳过，跳过不等于通过。

若只验收页面，可在 `backend/` 下显式启动测试夹具：

```powershell
..\.venv\Scripts\python.exe -m uvicorn tests.preview_app:create_preview_app --factory --host 127.0.0.1 --port 8016
```

该夹具使用 `local_simulation`，不启动 ROS 2 节点；每次启动生成新的测试数据库，保存到 `artifacts/`。这不是非 ROS 2 正式上位机，也不是 ROS 2 通信测试。

## 实机适配与验证边界

本版串口驱动提供事务编号应答匹配、设备接入与启停、参数回读写入和七通道状态透传。模拟取消会终止任务，真实固件的 `!STOP` 保留急停队列，必须保留结果待核对状态。真实串口断开后不能宣称机械臂已经停止。

`#SETPID`、`#SETLIMIT` 当前固件的节点号为 1～7；在运动命令区选择“全部”时，前端按节点逐个发送，遇到失败停止后续写入，不将 0 作为节点号发给固件。
