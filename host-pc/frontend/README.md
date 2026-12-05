# 普通版前端

普通版前端使用 Vue 3 和 Vite，页面按工作台视图拆分：

- `LiveApp.vue`：当前入口。
- `../../shared/workbench/Integrated/`：两版共用的基础控制、运动控制、示教控制及诊断区；每个组件拆分模板、逻辑和样式。
- `../../shared/workbench/useWorkbench.js`：状态轮询、设备操作与故障快照。

开发启动：

```powershell
npm.cmd ci
npm.cmd run dev
```

开发服务器使用 `5177` 端口，接口代理到普通版后端 `8017` 端口。

## 页面版本 v1.3.1

页面沿用 `../../test/cs/Integrated/index.html` 的紧凑布局与蓝灰配色：基础控制采用命令矩阵，运动控制采用六行关节滑条，示教控制采用左侧程序列表和右侧点位表。连接栏下常驻七节点诊断区，终端占工作区高度的30%。

程序列表至少显示十四个位置，空位用于新建程序。J1～J6 使用角度，J7 使用手爪开度百分比，留空表示手爪不动作。运行时间列保存采样时刻，回放等待时间在点位的“停留”中设置。切换三个页面会保留草稿；程序保存后持久化到后端数据库。

正式后端默认使用串口适配器；连接按钮提交实际连接请求，设备命令通过事务应答和状态回读核验。独立页面夹具使用 `local_simulation`，明确显示软件模拟，不能用于实机结论。

生产构建与本机预览：

```powershell
Set-Location D:\Desktop\t3\host-pc\frontend
npm.cmd run build
Set-Location ..\backend
python -m uvicorn app.main:app --host 127.0.0.1 --port 8017 --workers 1
```

浏览器访问 `http://127.0.0.1:8017/`。生产入口同时提供前端静态页面和后端接口。构建配置保留旧资源文件，不自动删除目录内容。前后端版本均为 v1.3.1；ROS 2版位于独立的 `teach-studio` 目录。
