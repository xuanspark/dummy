# Tauri单文件开发说明

桌面封装版本：0.1.1。日期：2026年12月7日。

本轮已经完成侧车源码、Tauri外壳源码、两版开发入口及构建脚本。Python侧车通过隔离验证。依照用户要求，没有安装Rust及Microsoft C++工具链，没有执行PyInstaller封装或Rust编译，也没有生成最终EXE。原生窗口和完整文件是否小于50 MB尚未验收。

## 结构及文件位置

- `desktop/tauri/`：Tauri 2窗口、侧车内嵌与按SHA-256校验释放、单窗口锁、退出保护。
- `desktop/sidecar.py`：普通版原有FastAPI后端与Vue静态页面同源提供；默认串口模式但不自动连接设备。
- ROS入口连接指定的外部ROS后端，转发HTTP与WebSocket。Windows封装不包含ROS运行库，不自动使用软件模拟替代ROS。
- `desktop/tauri_dev.py`：开发时复用现有Vite与后端；修改Vue、JavaScript及CSS继续热更新。
- `desktop/package.py`：构建两版Vue、封装Python侧车、检查冻结侧车、内嵌侧车后构建主EXE，再核验完整文件大小。
- `desktop/smoke.py`：仅对构建脚本新建的模拟侧车进行冒烟测试；本轮未运行冻结EXE测试。

主EXE运行时将侧车释放至Tauri用户缓存目录的哈希子目录，WebView2配置位于用户目录。业务数据库、串口原始日志、桌面事件及就绪文件位于应用本地数据目录的`local`或`ros2`子目录，通常在`%LOCALAPPDATA%/cn.pcux.t3.desktop`之下。PyInstaller侧车运行时还会使用系统临时目录。EXE所在目录不写入业务数据。此处“单文件”描述交付文件数量。

## 本轮验证方式

使用独立的`desktop/artifacts/sidecar-tests-*`数据库，不清空、不复用现场数据库。测试不连接串口、不启动虚拟机或桌面窗口，不操作键鼠。测试组设置2% CPU硬限额，侧车检测并继承已有限额，避免再嵌套一层。

当前全局Python的AnyIO文件不完整，因此本轮借用项目既有虚拟环境的依赖进行测试，没有安装或替换系统包。实际验证依赖为FastAPI 0.165.0、Uvicorn 0.54.0、HTTPX 0.28.1、WebSockets 17.4、psutil 7.2.2。`requirements-sidecar.txt`记录封装所用依赖范围，构建时应使用准备完整的独立Python环境。

在仓库根目录执行本轮相同的轻量验证：

```powershell
$env:PYTHONPATH = 'D:\Desktop\t3\teach-studio\.venv\Lib\site-packages'
$env:PYTHONIOENCODING = 'utf-8'
E:\Python\313\python.exe -m desktop.verify
```

结果写入新的`desktop/artifacts/verify-*`目录。测试保留原始日志和独立数据库，不删除文件。资源记录中的父进程平均CPU值不代表整机占用；测试子进程共同受到父进程的作业限额约束。

## 开发入口

暂不安装工具链时只能预检，不能启动Tauri原生窗口：

```powershell
python -m desktop.tauri_dev --check
python -m desktop.package
```

准备好Rust、Microsoft C++构建工具、系统WebView2和足够内存后，在对应前端目录执行：

```powershell
npm.cmd run desktop:tauri
```

普通版默认复用5177前端／8136后端，ROS版默认5176／8016。也可以在仓库根目录指定后端和前端端口：

```powershell
python -m desktop.tauri_dev --edition local --backend-url http://127.0.0.1:8136
python -m desktop.tauri_dev --edition ros2 --backend-url http://127.0.0.1:8016
```

默认最小化启动。需要立即显示时追加`--show`。旧`desktop:dev`入口保留。本轮只新增桌面入口，没有修改Vue页面版本号或控制协议。

开发入口只停止自己创建的Vite，不关闭复用的前后端。既有现场服务持有全局后台测试锁时，开发编译会提示等待，不能通过结束现场服务来释放锁。

## 后续单文件构建

以下命令是后续条件满足时的入口，本轮未执行构建：

```powershell
python -m desktop.package --build --output-root E:\T3-builds
```

脚本不安装任何工具，先检查工具链、Python依赖与内存，后台限制2% CPU，Cargo只使用一个构建作业。每次生成新目录，保留历史文件，不使用清理旧文件的参数。普通版和ROS版页面都嵌入侧车。排除Qt、pywebview、Tk和科学计算包，不附带WebView2离线安装包，不生成安装器。

交付目录`delivery`只包含`T3控制台.exe`。大小检查以完整主EXE的50,000,000字节为上限，超过上限返回失败并保留结果，不把“生成了文件”当作验收通过。侧车内嵌前先执行显式模拟的冻结EXE冒烟检查，检查就绪、静态页面、API、WebSocket和退出。

默认双击进入普通版；ROS版使用同一个EXE并指定实际后端：

```powershell
.\T3控制台.exe --edition ros2 --backend-url http://127.0.0.1:8016
```

## 生命周期边界

侧车使用随机端口与会话令牌进行就绪及关闭握手。同一数据目录不能启动两个后端；已有同版本、同配置的侧车仍在运行时复用原会话。

关闭普通版窗口前检查活动任务、示教、待完成操作和队列。设备连接后需要明确空队列且已失能；未知状态拒绝退出，窗口标题提示先完成收尾。允许退出后拒绝新的写请求，避免退出检查与新任务竞争。尚未连接且串口未打开时允许退出。ROS代理关闭只停止自己，不停止外部ROS后端。

HTTP客户端复用连接，保留重复查询参数、请求体和返回状态。HTTP后端不初始化不使用的证书库；HTTPS仍保留证书验证。WebSocket双向转发并清理断开的转发任务。跨来源写请求及跨来源WebSocket拒绝处理。

## 待验收

- Rust源码实际编译，生成并归档Cargo依赖锁定文件。
- Windows原生窗口、最小化、单窗口锁、缓存释放与再次启动。
- 冻结侧车内全部依赖和两版页面资源。
- 完整EXE文件大小、启动时间、运行资源与退出边界。
- 实际窗口中的Vue热更新；已有旧外壳热更新证据不能代替Tauri窗口验收。

这些项目不因源码已经完成而标记为实测通过。
