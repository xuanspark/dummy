# ROS 2 机械臂示教工作台

前端版本：1.1.2。论文范围：ROS 2 通信与调度。

本目录为 ROS 2 版；`../host-pc/` 为普通版，普通版前端版本为 2.1.2。两版各自的 `frontend/LiveApp.vue` 加载 [共享工作台](../shared/workbench/Workbench.vue)，使用 `../shared/pages/` 的模板和页面样式、`../shared/workbench/` 的逻辑和基础样式。ROS 2 版传入 `ros2` 标识，使用本版后端。

## 当前实现与边界

- Vue 工作台使用 750×700 像素的五块布局。运动控制页依次显示导航和节点状态、连接和设备控制、运动命令、关节滑条、终端。示教控制页将中间两块替换为程序列表和点位编辑区，其余三块位置不变。
- 共用页面通过 `/ws/status` 订阅设备状态与活动任务，悬停顶栏节点状态区可查看状态通道；断线或3秒无有效推送时HTTP兜底并退避重连，不重发动作。控制操作仍走HTTP，详见 `docs/API.md`。
- SQLite 保存程序、点位、设置、任务快照与执行事件，使用事务保存程序，使用版本号防止覆盖其他修改。
- ROS 2 三节点：`web_gateway`、`task_manager`、`robot_driver`。
- Topic 发布状态；Service 查询限位、切换示教和控制任务；Action 执行单点和整个程序。
- 单程序独占、逐点执行、循环、起始点、速度倍率、点位停留、暂停、恢复、停止与取消。
- 单点录制使用 `!TEACH_ON` / `!TEACH_OFF` 对应的示教状态语义；连续录制、静止过滤暂未实现。
- 拖动示教默认采集手爪，每点完整保存开度。回放按整数百分比比较最新反馈，开度未变不重复动作；取消采集的点不发手爪指令，0为有效目标。
- 暂停处理中、已暂停与急停分别显示，恢复前区分继续动作与解除急停。HOME等待不阻塞独立控制请求，详见 [双版上位机控制与手爪回放开发验收](../开发清单/双版上位机控制与手爪回放开发验收.md)。本轮仅软件和模拟页面验收。
- 设备驱动支持 `serial` 串口适配器与显式 `simulation` 模拟器。正式启动脚本默认使用串口模式，连接和运动需要界面显式提交；模拟运动不用于评价真实速度、误差或通信时延。
- 顶栏显示七节点状态，悬停节点可查看有效反馈的年龄。终端在有故障快照时提供导出功能。旧版独立模拟服务的验收记录见 [双版上位机故障诊断开发验收](../开发清单/双版上位机故障诊断开发验收.md)。
- **Ubuntu 22.04 / ROS 2 Humble 虚拟机已完成工作区构建、实际节点通信和 HTTP 桥接测试。** 设备仍是软件模拟器，不能将这些结果写成机械臂实机测试结果。

## 虚拟机运行入口

当前虚拟机：`192.168.2.5`；项目：`/opt/t3/teach-studio`；Web 服务：`http://192.168.2.5:8016/`。

详细步骤见 `docs/虚拟机部署说明.md`。构建与启动脚本默认使用 Humble，默认 ROS 域为 26，测试使用域 27；DDS 通信限制在虚拟机本机，宿主机通过 HTTP / WebSocket 访问。

```bash
cd /opt/t3/teach-studio
bash scripts/build.sh
bash scripts/verify.sh
TEACH_HOST=0.0.0.0 bash scripts/run.sh
```

已由 systemd 管理时使用 `systemctl status teach-studio`、`systemctl restart teach-studio`，不要再同时手动启动一份。

## 目录

```text
teach-studio/
├── frontend/                      # ROS 2 版工作台入口和 Vite 配置
├── backend/
│   ├── app/api/                    # HTTP 接口
│   ├── app/core/store.py           # SQLite
│   ├── app/core/ros_gateway.py     # ROS 2 网关节点
│   ├── app/core/runtime.py         # 自动化测试使用的模拟运行器
│   ├── tests/                     # 业务、HTTP、网关测试
│   └── data/                      # 本机数据库，不提交
├── ros2_ws/src/
│   ├── robot_core/                # 与 ROS 无关的校验与调度核心
│   ├── robot_interfaces/          # msg、srv、action
│   ├── robot_nodes/               # 驱动与调度节点
│   └── robot_tests/               # 实际启动节点的集成测试
├── docs/API.md                    # 接口契约
├── docs/论文实现对应表.md
├── docs/测试结果.md
└── artifacts/                     # 本地测试证据，不提交
```

## 正式运行：统一启动三节点

已验证环境为 Ubuntu 22.04.5 / ROS 2 Humble / 系统 Python 3.10。Jazzy 仍是原设计目标，本轮未在 Jazzy 上运行验证。ROS 2 二进制使用的 Python 必须与启动后端的 Python 一致，不能直接使用当前电脑的 Python 3.13 虚拟环境代替。

下面的 Linux 命令在 `teach-studio/` 下执行。需要 Node.js 22.12+ 或兼容的 24.x；前端锁文件已提交。

```bash
bash scripts/build.sh

cd frontend
npm ci
npm run build
cd ..
bash scripts/run.sh
```

浏览器访问 `http://127.0.0.1:8016/`。默认 `TEACH_RUNTIME=ros2_embedded`，后端创建并管理三个 ROS 2 节点，节点之间仍通过真实 Topic、Service、Action 通信。缺少 ROS 2 或消息接口时明确报错，不会自动退回本地模拟。

Windows 下也需要先安装并编译匹配的 ROS 2 环境，在已加载 ROS 2 的终端执行 `colcon build --merge-install`，再加载 `ros2_ws/install/local_setup.ps1`，安装后端依赖并启动。Windows ROS 2 构建流程本轮尚未验证。

这里的“统一启动”仅指进程内统一管理三节点，**尚未生成包含 ROS 2 运行库的免安装发行包**。

## 独立节点方式

不要与内嵌模式同时运行同名驱动、调度节点。每个终端都需加载 ROS 2 和工作区环境。

```bash
# 终端一：驱动与调度节点
ros2 launch robot_nodes simulation.launch.py

# 终端二：Web 网关
export TEACH_RUNTIME=ros2
cd backend
python -m uvicorn app.main:app --host 127.0.0.1 --port 8016 --workers 1

# 终端三：观察节点和通信接口
ros2 node list
ros2 topic list
ros2 service list
ros2 action list
ros2 topic echo /robot/status

# 终端四：ROS 2 调用 FastAPI 的桥接节点
ros2 launch robot_nodes fastapi_bridge.launch.py base_url:=http://127.0.0.1:8016
```

基础版只允许一个网关工作进程和一个数据库写入入口，不要使用 `--workers 2` 或同时启动两个指向同一数据库的网关。

独立节点方式下，FastAPI 使用 `TEACH_RUNTIME=ros2`，由 `simulation.launch.py` 提供驱动和调度节点；`fastapi_bridge` 通过 `/api/health`、`/api/status` 和 `/api/tasks/{id}/control` 验证 ROS 2 到 FastAPI 的通信链路。若后端运行在虚拟机中，将 `base_url` 改为虚拟机可达地址。

## 前端开发与热更新

ROS 2 版 Vite 使用 `5176` 端口，默认将 `/api` 和 `/ws` 转发至 `127.0.0.1:8016`。普通版使用 `5177 → 8136`。若后端位于虚拟机，请在启动 Vite 前将 `T3_BACKEND_URL` 设为可访问的后端地址。

```bash
cd frontend
npm run dev
```

Windows PowerShell 使用 `npm.cmd run dev`。浏览器访问 `http://127.0.0.1:5176/`，保存页面文件后热更新。

[五块布局测试版](../UI开发/五块布局/) 在 `5178` 使用 `test/cs` 的独立界面副本，和两版正式页面同步热更新。演示接口不连接正式后端或 ROS 节点。

离线入口为 `../test/cs/index.html` 和 `../test/cs/ROS版.html`。HTML 版使用独立的 `../test/cs/pages/` 和 `../test/cs/source/`，分别与正式模板和组件按原始字节双向同步。演示接口 `../test/cs/runtime/` 不参与同步，不接入真实设备或业务数据库。

开发服务监听两侧变更，构建前也会同步。在 `frontend/` 使用 `npm.cmd run html:status` 查看差异，未启动开发服务时用 `npm.cmd run html:sync` 手动同步。两侧改动冲突或已跟踪文件缺失时停止同步并人工核对。改动后按[根目录说明](../README.md#html-离线预览)构建两版并执行 `npm.cmd run html:check`。

## 测试

本机软件测试使用全新的临时 SQLite 文件，不连接机械臂，不删除用户数据库。

```powershell
# 在 teach-studio 下执行
.\.venv\Scripts\python.exe -m pip install -r backend/requirements-dev.txt -e ros2_ws/src/robot_core -e backend
.\.venv\Scripts\python.exe -m pytest backend/tests -q --junitxml=artifacts/unit-results.xml
```

实际 ROS 2 集成测试需在构建并加载工作区后执行：

```bash
cd ros2_ws
colcon test --packages-select robot_tests --event-handlers console_direct+
colcon test-result --verbose
cd ..
python -m pytest backend/tests/test_ros_gateway.py -q
```

`robot_tests` 使用独立测试域启动驱动与调度进程；网关测试验证内嵌三节点的 HTTP 到 Action 链路。缺少 `rclpy` 时，网关集成测试明确跳过，跳过不等于通过。

若只验收页面，可在 `backend/` 下显式启动测试夹具：

```powershell
..\.venv\Scripts\python.exe -m uvicorn tests.preview_app:create_preview_app --factory --host 127.0.0.1 --port 8016
```

该夹具使用 `local_simulation`，不启动 ROS 2 节点；每次启动生成新的测试数据库，保存到 `artifacts/`。这不是非 ROS 2 正式上位机，也不是 ROS 2 通信测试。

## 实机适配与验证边界

已有共用串口驱动、事务编号应答匹配、设备接入与启停、参数回读写入和七通道状态透传。模拟取消会终止任务，真实固件的 `!STOP` 保留急停队列，必须保留结果待核对状态。真实串口断开后不能宣称机械臂已经停止。本轮未连接机械臂，也未重新验证真实ROS 2节点与设备联调。

`#SETPID`、`#SETLIMIT` 当前固件的节点号为 1～7；在运动命令区选择“全部”时，前端按节点逐个发送，遇到失败停止后续写入，不将 0 作为节点号发给固件。
