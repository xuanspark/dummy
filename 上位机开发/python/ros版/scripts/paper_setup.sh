#!/usr/bin/env bash
# 构建当前源码，启动隔离实验，不触碰正式数据库。
set -eo pipefail
export ROS_DOMAIN_ID=28
source "$(dirname -- "${BASH_SOURCE[0]}")/environment.sh"
cd "$TEACH_ROOT"
mkdir -p artifacts/paper-20261125
cd "$TEACH_WS"
colcon build --symlink-install --parallel-workers 2 > "$TEACH_ROOT/artifacts/paper-20261125/build.log" 2>&1
cd "$TEACH_ROOT"
systemd-run --unit=t3-paper-driver --working-directory="$TEACH_ROOT" \
  --setenv=ROS_DOMAIN_ID=28 --setenv=ROS_LOCALHOST_ONLY=1 \
  --setenv=TEACH_DEVICE=simulation --setenv=ROS_LOG_DIR="$TEACH_ROOT/artifacts/paper-20261125/ros-log" \
  /bin/bash -c 'source scripts/environment.sh; exec ros2 run robot_nodes robot_driver'
systemd-run --unit=t3-paper-manager --working-directory="$TEACH_ROOT" \
  --setenv=ROS_DOMAIN_ID=28 --setenv=ROS_LOCALHOST_ONLY=1 \
  --setenv=ROS_LOG_DIR="$TEACH_ROOT/artifacts/paper-20261125/ros-log" \
  /bin/bash -c 'source scripts/environment.sh; exec ros2 run robot_nodes task_manager'
systemd-run --unit=t3-paper-web --working-directory="$TEACH_ROOT" \
  --setenv=ROS_DOMAIN_ID=28 --setenv=TEACH_RUNTIME=ros2 --setenv=TEACH_HOST=0.0.0.0 \
  --setenv=TEACH_PORT=8017 --setenv=TEACH_DB_PATH="$TEACH_ROOT/artifacts/paper-20261125/paper.db" \
  /bin/bash scripts/run.sh
