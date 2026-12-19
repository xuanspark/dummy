# T3 机械臂控制与上位机项目

本项目包含机械臂控制固件、Windows 上位机、ROS 2 示教工作台、设备通信库、离线 HTML 预览工具和测试资料。

项目提供两套上位机，共用 750×700 像素的五块布局。

- 普通版位于 `host-pc/`，前端 2.1.1、后端 1.10.0，使用本地 Python 后端，不依赖 ROS 2。
- ROS 2 版位于 `teach-studio/`，前端 1.1.1、后端 0.11.0，包含 FastAPI 后端、ROS 2 工作空间和示教流程。
- 两套正式前端由各自的 `LiveApp.vue` 加载 [共享工作台](shared/workbench/Workbench.vue)。模板和页面样式在 `shared/pages/`，组件逻辑和基础样式在 `shared/workbench/`。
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

两版功能、38 条命令、实机验证边界和现场复测步骤见[双版上位机开发清单](开发清单/双版上位机开发清单-20261219.md)。

运动控制页从上到下依次是导航与 J1～J7 节点状态、连接与设备控制、运动命令、关节滑条、终端，高度分别为 30、50、180、190、250 像素。切到示教控制时，中间两块合为程序列表和点位编辑区，顶栏、连接栏与终端保持原位。

| 开发入口 | 本机地址 | 默认接口代理 |
| --- | --- | --- |
| [普通版前端](host-pc/frontend/README.md) | <http://127.0.0.1:5177/> | `/api` 和 `/ws` → `127.0.0.1:8136` |
| [ROS 2 版前端](teach-studio/README.md) | <http://127.0.0.1:5176/> | `/api` 和 `/ws` → `127.0.0.1:8016` |
| [五块布局原型](UI开发/五块布局/) | <http://127.0.0.1:5178/> | 独立本地交互，无后端代理 |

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

首次使用五块布局时先运行 `npm.cmd --prefix UI开发/五块布局 ci`。测试版通过 `test/cs/source` 和 `test/cs/pages` 加载同步界面，与普通版和 ROS 版一起热更新；使用 `test/cs/runtime` 演示数据，不连接设备。旧原型 `UI开发/五块布局/src/views` 已保留，不再是当前页面入口。

### 普通版后端

在项目根目录执行以下命令。

```powershell
Set-Location host-pc/backend
python -m pip install -r requirements-dev.txt
$env:PYTHONPATH = "../../shared/device"
python -m uvicorn app.main:app --host 127.0.0.1 --port 8136
```

以上命令将普通版后端启动在 `http://127.0.0.1:8136/`，与前端默认代理一致。

### 普通版前端

```powershell
Set-Location host-pc/frontend
npm.cmd install
npm.cmd run dev
```

普通版 Vite 开发服务使用 `5177` 端口。若后端另选端口，在启动 Vite 前将 `T3_BACKEND_URL` 设为对应的后端地址。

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
| 页面模板和页面样式 | `shared/pages/` | `test/cs/pages/` |
| 组件、逻辑和基础样式 | `shared/workbench/` | `test/cs/source/` |
| 演示接口 | 不使用 | `test/cs/runtime/` |

两份源码不跨目录引用。`devtools/html_preview/sync.mjs` 按原始字节双向同步以上两组源码，演示接口不参与同步。任一正式前端启动开发服务后会监听两侧变更，生产构建前也会同步。同一文件两侧改动不同，或已跟踪的文件缺失时，先停止同步并人工核对，不覆盖或自动删除文件。

在任一正式前端目录使用以下命令。修改后先检查差异，没有开发服务时手动同步，再复核另一侧内容。按下文流程构建两版后检查离线资源。

```powershell
npm.cmd run html:status
npm.cmd run html:sync
```

仅构建 HTML 版时，先停止两套正式前端的开发服务，再运行 `npm.cmd run html:build`。不要直接修改 `test/cs/assets/workbench.js`、`workbench.css`、同步基线 `sync-state.json` 和构建记录 `同步记录.json`。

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

前端生产构建与离线校验。在项目根目录执行：

```powershell
Set-Location host-pc/frontend
npm.cmd run build
Set-Location ../../teach-studio/frontend
npm.cmd run build
npm.cmd run html:check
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
