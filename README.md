# T3 机械臂控制与上位机项目

本仓库包含机械臂控制固件、四个独立的 Windows 上位机、Linux ROS 2 工作台、HTML 离线预览、设备通信代码和测试资料。

## 旧项目与当前项目的区别

| 项目 | 旧说明中的路径 | 当前路径 | 当前运行方式 |
| --- | --- | --- | --- |
| Python 普通版 | `host-pc/` | `上位机开发/python/普通版/` | Windows 本地 Python 后端，直接使用串口设备 |
| Python ROS 版 | `teach-studio/` | `上位机开发/python/ros版/` | Linux ROS 2 Humble 网关；Windows 桌面程序通过 HTTP/WebSocket 连接网关 |
| Rust 普通版 | 旧说明未提供 | `上位机开发/rust版/普通版/` | Windows 原生 Rust 后端，直接使用串口设备 |
| Rust ROS 版 | 旧说明未提供 | `上位机开发/rust版/ros版/` | Windows 原生 Rust 桌面桥接程序，通过 `T3_ROS_URL` 连接 ROS 2 适配节点 |

旧目录 `host-pc/` 和 `teach-studio/` 已不是当前启动入口。旧文档、旧测试脚本中出现的这两个名称只用于历史记录或兼容性参考，开发、构建和测试应使用 `上位机开发/` 下的四个版本目录。

当前四个版本的前端和后端分别放在各自目录中，运行时数据目录也按版本隔离，不共用数据库、日志或配置：

| 版本 | 当前版本 | 默认数据目录 |
| --- | --- | --- |
| Python 普通版 | `v3.1.7` | `%LOCALAPPDATA%\\T3\\python-local\\v3.1.7` |
| Python ROS 版 | `v2.1.7` | `%LOCALAPPDATA%\\T3\\python-ros\\v2.1.7` |
| Rust 普通版 | `v1.1.7` | `%LOCALAPPDATA%\\T3\\rust-local\\v1.1.7` |
| Rust ROS 版 | `v1.1.7` | `%LOCALAPPDATA%\\T3\\rust-ros\\v1.1.7` |

可以用环境变量 `T3_DATA_DIR` 为单次运行指定其他数据目录。不同版本不要设置为同一个目录，否则无法独立对比旧版和新版数据。

## 当前目录

```text
t3/
├── dummy/                  固件工程
│   ├── dummy-ref-core-fw/  REF 主控固件
│   ├── dummy-35motor-fw/   35 子板固件
│   ├── dummy-42motor-fw/   42 子板固件
│   └── esp32-iot/          ESP32 网络桥工程
├── 上位机开发/
│   ├── python/
│   │   ├── 普通版/          Python 本地串口版
│   │   └── ros版/           Python ROS 2 版
│   ├── rust版/
│   │   ├── 普通版/          Rust 本地串口版
│   │   └── ros版/           Rust ROS 2 桥接版
│   └── logo/                页面 Logo 和 EXE 图标
├── shared/                  HTML 预览同步使用的页面资源
├── test/cs/                 离线 HTML 预览入口
├── UI开发/                  页面原型和布局参考
├── devtools/                HTML 同步和测试工具
├── recovered/               旧版 DummyTOOL 恢复资料
├── out/                     固件归档目录，只包含 35、42、ref
├── 开发清单/                开发任务、问题定位和验收文档
├── 编译指南.md              固件编译与烧录说明
├── 修改日志.md              按倒序记录的修改历史
└── AGENTS.md                项目开发规则
```

## 四个上位机

四个版本都包含独立的 `frontend/` 和 `backend/`，页面功能保持一致，后端运行时按版本使用不同实现。

| 版本 | 前端开发端口 | 后端端口 | 说明 |
| --- | ---: | ---: | --- |
| Python 普通版 | `5176` | `8136` | 本地 Python 串口驱动 |
| Python ROS 版 | `5177` | `8016` | Linux ROS 2 网关 |
| Rust 普通版 | `5178` | `8137` | Windows 原生 Rust 串口驱动 |
| Rust ROS 版 | `5179` | `8138` | Windows Rust 网关，连接 ROS 2 适配节点 |

### Python 普通版

目录：`上位机开发/python/普通版/`

```powershell
Set-Location '上位机开发/python/普通版/backend'
python -m pip install -r requirements-dev.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8136
```

前端：

```powershell
Set-Location '上位机开发/python/普通版/frontend'
npm.cmd ci
npm.cmd run dev
```

正式桌面版使用 `build.ps1` 构建，必须指定新的 `out` 版本目录，不能覆盖已有 EXE：

```powershell
Set-Location '上位机开发/python/普通版'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\\build.ps1 `
  -SkipInstall -OutputDir 'D:\\Desktop\\t3\\上位机开发\\python\\普通版\\out\\v3.1.7-日期'
```

### Python ROS 版

目录：`上位机开发/python/ros版/`

Python ROS 版的 ROS 2 节点运行在 Linux/Ubuntu 22.04 + ROS 2 Humble 环境。Windows EXE 只提供桌面界面和转发入口，不会把 ROS 2 运行库静默替换成本地串口或模拟器。

Linux 网关启动：

```bash
cd 上位机开发/python/ros版
bash scripts/build.sh
bash scripts/verify.sh
bash scripts/run.sh
```

Windows 桌面入口默认连接 `http://127.0.0.1:8016`，可用 `T3_BACKEND_URL` 指定端口转发地址。前端开发端口为 `5177`。

### Rust 普通版

目录：`上位机开发/rust版/普通版/`

Rust 普通版不依赖 Python、Linux 或 ROS 2，后端直接使用 Windows 串口驱动。构建脚本默认从 `E:\\VSS` 查找 MSVC 和 Windows SDK：

```powershell
Set-Location '上位机开发/rust版/普通版'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\\build.ps1 `
  -OutputDir 'D:\\Desktop\\t3\\上位机开发\\rust版\\普通版\\out\\v1.1.7-日期'
```

### Rust ROS 版

目录：`上位机开发/rust版/ros版/`

Rust ROS 版是 Windows 原生桌面桥接程序，不在 EXE 内打包 Linux ROS 2。它通过 `T3_ROS_URL` 访问 ROS 2 适配节点，默认地址为 `http://127.0.0.1:18018`。没有适配节点时，页面显示离线并拒绝运动请求，不会自动降级为普通版串口驱动。

```powershell
Set-Location '上位机开发/rust版/ros版'
$env:T3_ROS_URL = 'http://127.0.0.1:18018'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\\build.ps1 `
  -OutputDir 'D:\\Desktop\\t3\\上位机开发\\rust版\\ros版\\out\\v1.1.7-日期'
```

## EXE 输出规则

每次上位机功能、页面或 Bug 修改后都要重新编译，并使用新的版本号或批次号保存。当前版本的交付位置为：

```text
上位机开发/python/普通版/out/v3.1.7-日期/T3普通版.exe
上位机开发/python/ros版/out/v2.1.7-日期/T3ROS版.exe
上位机开发/rust版/普通版/out/v1.1.7-日期/t3-serial.exe
上位机开发/rust版/ros版/out/v1.1.7-日期/t3-ros.exe
```

`out/` 目录只用于本地编译产物，不提交 Git。源码、配置、测试和说明仍提交到仓库。

## HTML 离线预览

当前 HTML 预览目录为 `test/cs/`，入口包括：

- `test/cs/index.html`
- `test/cs/普通版.html`
- `test/cs/ROS版.html`

离线预览只用于布局和交互检查，不连接真实设备、真实数据库或真实网络指令。页面源码与正式前端保持独立文件，通过 `devtools/html_preview/sync.mjs` 同步并检查，不手工修改生成的 `assets/workbench.js` 和 `assets/workbench.css`。

## 固件工程

固件工程位于 `dummy/`，详细工具链、编译命令、烧录方式和输出要求见 [编译指南](编译指南.md)。固件 Release 归档只放在根目录 `out/`：

```text
out/
├── 35/
├── 42/
└── ref/
```

每个批次保留同名的 `.bin`、`.hex`、`.elf`、`.map` 四个文件，不生成哈希文件；临时构建写入对应工程的 `build/`。

## 测试

测试前先阅读 [AGENTS.md](AGENTS.md)，确认项目服务、端口和测试数据目录。离线页面测试不能替代 EXE 测试，软件接口返回成功也不能单独代替实机动作验收。

Python 后端测试：

```powershell
Set-Location '上位机开发/python/普通版/backend'
python -m pytest tests -q

Set-Location '../../ros版/backend'
python -m pytest tests -q
```

Rust 后端和前端测试：

```powershell
Set-Location '上位机开发/rust版/普通版/frontend'
npm.cmd ci
npm.cmd test
Set-Location '../backend'
cargo test --locked
```

ROS 版使用对应的 `上位机开发/rust版/ros版/` 或 `上位机开发/python/ros版/` 目录执行同类检查；Python ROS 2 集成测试必须在已加载 ROS 2 工作空间的 Linux 环境运行。

## 相关文档

- [项目规则](AGENTS.md)
- [编译指南](编译指南.md)
- [修改日志](修改日志.md)
- [开发清单](开发清单/)
- [HTML 预览说明](test/cs/使用说明.md)
- [Python ROS 版说明](上位机开发/python/ros版/README.md)
- [普通版后端说明](上位机开发/python/普通版/backend/README.md)
