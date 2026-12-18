# T3 机械臂控制与上位机项目

本项目包含机械臂控制固件、Windows 上位机、ROS 2 示教工作台、设备通信库、离线 HTML 预览工具和测试资料。

项目当前分为两套上位机界面。

- 普通版位于 `host-pc/`，使用本地 Python 后端，不依赖 ROS 2。
- ROS 2 版位于 `teach-studio/`，包含 FastAPI 后端、ROS 2 工作空间和示教流程。
- 两套正式前端共用 `shared/pages/` 与 `shared/workbench/`。
- 离线 HTML 预览位于 `test/cs/`，使用独立的 HTML 模板和演示接口。

## 项目目录

```text
t3/
├── dummy/                  固件工程
│   ├── dummy-ref-core-fw/  REF 主控固件
│   ├── dummy-35motor-fw/   35 子板固件
│   ├── dummy-42motor-fw/   42 子板固件
│   └── esp32-iot/          ESP32 网络桥工程
├── host-pc/                普通版上位机
│   ├── backend/             Python 后端
│   └── frontend/            Vue 前端
├── teach-studio/            ROS 2 示教工作台
│   ├── backend/             FastAPI 后端
│   ├── frontend/            Vue 前端
│   └── ros2_ws/             ROS 2 工作空间
├── shared/                  共用设备通信和前端工作台代码
│   ├── device/              t3-device-link Python 包
│   ├── pages/               正式页面模板
│   └── workbench/            共用页面逻辑和组件
├── test/cs/                 离线 HTML 预览
├── UI开发/                  按布局分类的独立上位机原型
├── devtools/                数据阅读、HTML 同步和证据图工具
├── recovered/               旧版 DummyTOOL 上位机恢复资料
├── out/                     固件归档目录
├── 开发清单/                开发任务和验收文档
├── 测试数据/                测试记录和原始证据
├── 编译指南.md              固件编译说明
└── 修改日志.md              项目修改记录
```

## 上位机开发

### 独立测试版

测试页面按界面特征放在 [UI开发](UI开发/) 中。以下命令都从项目根目录执行。

| 目录 | 页面与启动方式 |
| --- | --- |
| [3D预览版](UI开发/3D预览版/测试说明.md) | 两栏、三栏共用的 Vue 源码、三维模型与构建工具。`python UI开发/3D预览版/serve.py` 启动本地静态服务。 |
| [两栏布局](UI开发/两栏布局/index.html) | 默认打开运动控制，地址为 <http://127.0.0.1:8129/>；同目录有[参考整合版](UI开发/两栏布局/参考整合版.html)和[优化稿](UI开发/两栏布局/参考整合版-优化.html)。 |
| [三栏布局](UI开发/三栏布局/index.html) | 基础控制、三维预览、运动控制并排。可访问 <http://127.0.0.1:8129/board2/>，或用 `--board2` 单独启动在 8130。 |
| [三块布局](UI开发/三块布局/index.html) | 历史静态稿 `6d32ec81`，高度 30、385、385 像素，可直接打开。 |
| [四块布局](UI开发/四块布局/index.html) | 历史静态稿 `a3515628`，高度 50、250、300、200 像素，可直接打开。 |
| [五块布局](UI开发/五块布局/) | 当前 750 × 700 的运动控制和示教控制原型。`npm.cmd --prefix UI开发/五块布局 run dev` 启动热更新，地址为 <http://127.0.0.1:5178/>。 |

首次使用五块布局时先运行 `npm.cmd --prefix UI开发/五块布局 ci`。普通版和 ROS 版的 HTML 同步目录仍为 `test/cs/`。

### 普通版后端

在项目根目录执行以下命令。

```powershell
Set-Location host-pc/backend
python -m pip install -r requirements-dev.txt
$env:PYTHONPATH = "../../shared/device"
python -m uvicorn app.main:app --host 127.0.0.1 --port 8017
```

普通版后端默认地址为 `http://127.0.0.1:8017/`。

### 普通版前端

```powershell
Set-Location host-pc/frontend
npm.cmd install
npm.cmd run dev
```

普通版 Vite 开发服务默认使用 `5173` 端口。前端会把 `/api` 和 `/ws` 请求转发到后端。

### ROS 2 后端

ROS 2 后端需要 Ubuntu 22.04、ROS 2 Humble、Python 3.10 和已经构建的 ROS 2 工作空间。

```bash
cd teach-studio
bash scripts/build.sh
bash scripts/verify.sh
TEACH_HOST=127.0.0.1 bash scripts/run.sh
```

ROS 2 后端默认使用 `8016` 端口。正式运行前需要加载 ROS 2 和工作空间环境。

### ROS 2 前端

```powershell
Set-Location teach-studio/frontend
npm.cmd install
npm.cmd run dev
```

ROS 2 前端默认使用 `5176` 端口。前端开发服务会把 `/api` 和 `/ws` 请求转发到 ROS 2 后端。

## HTML 离线预览

离线入口位于 `test/cs/`。

- `index.html` 是默认入口。
- `普通版.html` 是普通版预览。
- `ROS版.html` 是 ROS 2 版预览。

离线预览只用于界面布局和交互检查，不连接真实设备、业务数据库或真实网络指令。

正式前端与 HTML 预览使用两份独立源码。

| 内容 | 正式前端 | HTML 预览 |
| --- | --- | --- |
| 页面模板 | `shared/pages/` | `test/cs/pages/` |
| 组件和逻辑 | `shared/workbench/` | `test/cs/source/` |
| 演示接口 | 不使用 | `test/cs/runtime/` |

修改页面后，在任一前端目录执行以下命令检查同步状态。

```powershell
npm.cmd run html:status
npm.cmd run html:sync
npm.cmd run build
npm.cmd run html:check
```

不要直接修改 `test/cs/assets/workbench.js` 和 `test/cs/assets/workbench.css`，它们由构建工具生成。

## 设备通信

`shared/device/` 提供 `t3-device-link` Python 包，负责串口传输、设备状态、关节反馈、手爪控制、示教和事件处理。

安装共用通信包可以使用可编辑安装。

```powershell
python -m pip install -e shared/device
```

正式设备通信需要明确使用串口模式，并经过连接、状态查询和安全检查后再执行运动指令。离线模拟器只用于软件流程和界面验证，不能代表真实机械臂的速度、误差或通信性能。

## 固件工程

固件工程位于 `dummy/`。详细工具链、编译命令、烧录方式和输出文件要求见 [编译指南](编译指南.md)。

固件归档目录遵循以下结构。

```text
out/
├── 35/       35 子板固件
├── 42/       42 子板固件
└── ref/      REF 主控固件
```

每批 Release 固件需要同时保留 `.bin`、`.hex`、`.elf` 和 `.map` 文件，并核对文件哈希。临时编译文件放在各工程自己的 `build/` 目录中。

## 测试与检查

普通版后端测试。

```powershell
Set-Location host-pc/backend
python -m pytest tests -q
```

ROS 2 后端测试。

```bash
cd teach-studio
python -m pytest backend/tests -q
cd ros2_ws
colcon test --packages-select robot_tests --event-handlers console_direct+
colcon test-result --verbose
```

前端生产构建。

```powershell
Set-Location host-pc/frontend
npm.cmd run build
Set-Location ../../teach-studio/frontend
npm.cmd run build
```

实机测试需要保留串口原始日志、事务记录、设备状态和故障注入信息。软件接口返回成功不能单独作为机械臂动作和视觉结果的验收依据。

## 旧版上位机恢复资料

`recovered/` 保存从旧版 DummyTOOL 程序恢复的源码、字节码、资源和离线校验结果。它用于历史行为对照和兼容性分析。恢复资料不能替代当前 `host-pc/` 或 `teach-studio/` 的正式运行入口。

## 相关文档

- [编译指南](编译指南.md)
- [修改日志](修改日志.md)
- [HTML 预览说明](test/cs/使用说明.md)
- [普通版后端说明](host-pc/backend/README.md)
- [ROS 2 示教工作台说明](teach-studio/README.md)
- [开发任务清单](开发清单/)

项目中的本地构建产物、运行数据库、缓存和临时测试输出按照根目录 `.gitignore` 管理。修改代码、页面、固件或测试流程前，请先阅读 [AGENTS.md](AGENTS.md)。
