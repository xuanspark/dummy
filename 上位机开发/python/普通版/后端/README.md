# 普通版后端

这是机械臂普通版工作台后端，版本 `1.5.1`。目录和 API 与 `teach-studio` 保持一致，但运行核心是独立的纯 Python 本地运行器，不加载 ROS2。

## 运行

```powershell
cd host-pc/backend
python -m pip install -r requirements-dev.txt
$env:PYTHONPATH = "../../shared/device"
python -m uvicorn app.main:app --host 127.0.0.1 --port 8017
```

浏览器访问 `http://127.0.0.1:8017/`。默认数据库位于 `backend/data/teach.db`，可使用 `TEACH_DB_PATH` 指定其他路径。

## 结构

- `app/api/`：运动、设置、示教和任务接口。
- `app/core/`：运行器与 SQLite 持久化。
- `robot_core/`：点位校验、任务调度和本地设备模拟器。
- `tests/`：普通版 API 与核心测试。

正式入口默认使用串口设备，连接仅查询状态，运动需要显式提交。`tests.preview_app:create_preview_app` 使用独立空数据库和软件模拟设备，适用于界面、任务状态和示教流程验收，不代表真实机械臂的速度、误差或通信性能。

采点接口 `POST /api/programs/{id}/record` 默认包含手爪，显式传 `?include_hand=false` 时保存 `hand_action="none"`。未采手爪的点不发送手爪动作；0开度是有效目标。重复目标完整保留，执行层按最新反馈决定是否需要动作。接口详情与ROS版 `teach-studio/docs/API.md` 的共用HTTP契约一致。
