#!/usr/bin/env bash
# 构建当前源码，启动隔离实验，不触碰正式数据库。
set -eo pipefail
cd /opt/t3/teach-studio
export ROS_DOMAIN_ID=28
source scripts/environment.sh
mkdir -p artifacts/paper-20261125
cd ros2_ws
colcon build --symlink-install --parallel-workers 2 > ../artifacts/paper-20261125/build.log 2>&1
cd ..
source ros2_ws/install/setup.bash
systemd-run --unit=t3-paper-driver --working-directory=/opt/t3/teach-studio \
  --setenv=ROS_DOMAIN_ID=28 --setenv=ROS_LOCALHOST_ONLY=1 \
  --setenv=ROS_LOG_DIR=/opt/t3/teach-studio/artifacts/paper-20261125/ros-log \
  /bin/bash -c 'source scripts/environment.sh; exec ros2 run robot_nodes robot_driver'
systemd-run --unit=t3-paper-manager --working-directory=/opt/t3/teach-studio \
  --setenv=ROS_DOMAIN_ID=28 --setenv=ROS_LOCALHOST_ONLY=1 \
  --setenv=ROS_LOG_DIR=/opt/t3/teach-studio/artifacts/paper-20261125/ros-log \
  /bin/bash -c 'source scripts/environment.sh; exec ros2 run robot_nodes task_manager'
systemd-run --unit=t3-paper-web --working-directory=/opt/t3/teach-studio \
  --setenv=ROS_DOMAIN_ID=28 --setenv=TEACH_RUNTIME=ros2 --setenv=TEACH_HOST=0.0.0.0 \
  --setenv=TEACH_PORT=8017 --setenv=TEACH_DB_PATH=/opt/t3/teach-studio/artifacts/paper-20261125/paper.db \
  /bin/bash scripts/run.sh
