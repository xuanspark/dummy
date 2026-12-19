# ROS 2 版后端

版本 2.0.0。实现 SQLite 存储、程序管理、运动任务、示教采点、执行记录和 ROS 2 网关。本目录的 `robot_link` 为本版独立串口驱动，`ros2_ws` 为本版 ROS 2 工作区。

完整启动流程见上一级 `README.md`，接口契约见 `../docs/API.md`。

虚拟机项目根目录可执行 `bash scripts/build.sh`、`bash scripts/verify.sh`、`bash scripts/run.sh`。部署细节见 `../docs/虚拟机部署说明.md`。

- 正式入口：`python -m uvicorn app.main:app --host 127.0.0.1 --port 8016 --workers 1`。
- 默认模式：`ros2_embedded`，需要已加载并构建的 ROS 2 环境，统一启动三个节点。
- 外部节点模式：`TEACH_RUNTIME=ros2`，先启动驱动和调度节点。
- 数据库：`data/teach.db`，可用 `TEACH_DB_PATH` 指定。
- 自动化测试：`python -m pytest tests -q`；测试夹具不等于正式的非 ROS 2 上位机。

启动脚本默认使用 `TEACH_DEVICE=serial`，需要在页面明确连接设备。使用模拟器时显式传入 `TEACH_DEVICE=simulation`，并单独设置 `TEACH_DB_PATH`、`ROS_DOMAIN_ID` 和 `TEACH_PORT`。
