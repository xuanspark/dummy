#!/usr/bin/env bash
# 单独启动隔离测试节点，用于通信故障恢复。
set -eo pipefail
source "$(dirname -- "${BASH_SOURCE[0]}")/environment.sh"
for item in driver manager; do
  node=robot_driver
  if [[ "$item" == manager ]]; then node=task_manager; fi
  systemctl reset-failed "t3-paper-$item.service" || true
  systemd-run --unit="t3-paper-$item" --working-directory="$TEACH_ROOT" \
    --setenv=ROS_DOMAIN_ID=28 --setenv=ROS_LOCALHOST_ONLY=1 \
    --setenv=TEACH_DEVICE=simulation --setenv=ROS_LOG_DIR="$TEACH_ROOT/artifacts/paper-20261125/ros-log" \
    /bin/bash -c "source scripts/environment.sh; exec ros2 run robot_nodes $node"
done
