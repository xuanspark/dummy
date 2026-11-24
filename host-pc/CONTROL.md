# 机械臂普通版工作台

版本：`1.0.0`

`host-pc` 是不依赖 ROS2 的普通版本，目录格式与 `teach-studio` 一致。`teach-studio` 保留为 ROS2 版本，两个版本共享页面和 API 的组织方式，但运行核心独立维护。

## 启动顺序

1. 启动后端：

   ```powershell
   cd host-pc/backend
   python -m uvicorn app.main:app --host 127.0.0.1 --port 8017
   ```

2. 启动前端开发服务器：

   ```powershell
   cd host-pc/frontend
   npm.cmd ci
   npm.cmd run dev
   ```

3. 打开 `http://127.0.0.1:5177/`。

生产式单进程运行时，先执行 `npm.cmd run build`，再从 `host-pc/backend` 启动后端，后端会自动托管 `frontend/dist`。

## 普通版边界

- 使用纯 Python 运行核心和 SQLite，不加载 ROS2 工作区。
- 默认设备是软件模拟设备，支持点位运动、暂停、继续、停止、取消、示教采点和程序回放。
- 软件限位、任务快照和执行记录由后端统一校验和保存。
- 模拟结果不能替代真实机械臂的实机验收、通信延迟或运动误差测量。

## 测试

```powershell
cd host-pc/backend
python -m pytest tests -q
```
