# Teach Studio Backend

ROS 2 论文版后端，版本 0.7.1。实现 SQLite 存储、程序管理、运动任务、示教采点、执行记录和 ROS 2 网关。历史版本已在 Ubuntu 22.04 / ROS 2 Humble 虚拟机运行验证；本次WebSocket页面接入完成软件验收，尚未更新虚拟机部署。

完整启动流程见上一级 `README.md`，接口契约见 `../docs/API.md`。

虚拟机项目根目录可执行 `bash scripts/build.sh`、`bash scripts/verify.sh`、`bash scripts/run.sh`。部署细节见 `../docs/虚拟机部署说明.md`。

- 正式入口：`python -m uvicorn app.main:app --host 127.0.0.1 --port 8016 --workers 1`。
- 默认模式：`ros2_embedded`，需要已加载并构建的 ROS 2 环境，统一启动三个节点。
- 外部节点模式：`TEACH_RUNTIME=ros2`，先启动驱动和调度节点。
- 数据库：`data/teach.db`，可用 `TEACH_DB_PATH` 指定。
- 自动化测试：`python -m pytest tests -q`；测试夹具不等于正式的非 ROS 2 上位机。

当前驱动为软件模拟器，没有串口接入，不会驱动真实机械臂。
