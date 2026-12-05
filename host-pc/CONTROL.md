# 机械臂普通版工作台

版本：`1.3.1`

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
- 正式入口默认使用串口适配器，连接后先查询状态；运动需要界面显式确认。页面验收使用独立的 `local_simulation` 夹具。
- 软件限位、任务快照和执行记录由后端统一校验和保存。
- 模拟结果不能替代真实机械臂的实机验收、通信延迟或运动误差测量。
- 七节点在线状态、故障节点、反馈年龄和等待命令常驻显示；故障或节点离线时禁用点位回放，可导出故障时的状态、任务和最近日志。
- 本轮软件验收说明见项目根目录 `双版上位机故障诊断开发验收.md`。设备保护、固件及硬件未在本轮修改。

## 测试

```powershell
cd host-pc/backend
python -m pytest tests -q
```
