# 普通版前端

普通版前端使用 Vue 3 和 Vite，页面按工作台视图拆分：

- `LiveApp.vue`：当前入口。
- `../../shared/workbench/Integrated/`：两版共用的基础控制、运动控制、示教控制及诊断区；每个组件拆分模板、逻辑和样式。
- `../../shared/workbench/useWorkbench.js`：状态订阅、设备操作与故障快照。
- `../../shared/workbench/statusChannel.mjs`、`statusUpdates.mjs`：WebSocket连接、断线重连及HTTP兜底。

开发启动：

```powershell
npm.cmd ci
npm.cmd run dev
```

开发服务器使用 `5177` 端口，接口代理到普通版后端 `8017` 端口。

## 页面版本 v1.5.1

当前离线HTML入口为 `../../test/cs/index.html`。正式前端使用 `../../shared/pages/` 与 `../../shared/workbench/`，HTML版使用独立的 `../../test/cs/pages/` 与 `../../test/cs/source/`。开发服务和构建会按差异双向同步，也可执行 `npm.cmd run html:sync`，通过 `npm.cmd run html:status` 查看同步进度。两边同一文件都改过时停止同步，保留各自内容等待核对。基础控制采用命令矩阵，运动控制采用六行关节滑条，示教控制采用左侧程序列表和右侧点位表；连接栏下常驻七节点诊断区。

程序列表至少显示十四个位置，空位用于新建程序。J1～J6 使用角度，J7 使用手爪开度百分比，留空表示手爪不动作。运行时间列保存采样时刻，回放等待时间在点位的“停留”中设置。切换三个页面会保留草稿；程序保存后持久化到后端数据库。

正式后端默认使用串口适配器；连接按钮提交实际连接请求，设备命令通过事务应答和状态回读核验。独立页面夹具使用 `local_simulation`，明确显示软件模拟，不能用于实机结论。

生产构建与本机预览：

```powershell
Set-Location D:\Desktop\t3\host-pc\frontend
npm.cmd run build
Set-Location ..\backend
python -m uvicorn app.main:app --host 127.0.0.1 --port 8017 --workers 1
```

浏览器访问 `http://127.0.0.1:8017/`。生产入口同时提供前端静态页面和后端接口。构建配置保留旧资源文件，不自动删除目录内容。前后端版本均为 v1.5.1；ROS 2版位于独立的 `teach-studio` 目录。

两版共享工作台均订阅同源 `/ws/status`，HTTPS页面使用WSS。设备状态与活动任务每200 ms推送，控制命令仍经HTTP提交；顶部显示当前使用WebSocket还是HTTP兜底。连接中断或3秒无有效推送后启用HTTP，重连间隔按1、2、4、8、15秒退避；有效消息恢复后停止周期HTTP状态查询。健康检查每10秒、增量日志约每秒读取，终态缺失时单独读取最后一个任务。重连只恢复状态订阅，不重发设备动作。

拖动示教默认采集手爪，每点保留实际开度。取消采集的点回放不发手爪动作；填写0是有效闭合目标。回放按设备整数百分比比较最新反馈，开度未变不重复发指令。暂停处理中、已暂停和急停独立显示，恢复需按对应状态确认。
