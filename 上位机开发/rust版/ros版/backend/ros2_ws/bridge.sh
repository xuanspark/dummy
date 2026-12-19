#!/usr/bin/env bash
# 只安装本版 ROS 消息与串口依赖，不加载其他工作区的工程路径。
set -eo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
source "/opt/ros/${ROS_DISTRO:-humble}/setup.bash"
export ROS_DOMAIN_ID="${T3_ROS_DOMAIN_ID:-47}"
export ROS_LOCALHOST_ONLY=1
export ROS_LOG_DIR="${ROS_LOG_DIR:-$PWD/data/ros-logs}"
mkdir -p -- "$ROS_LOG_DIR"
export TEACH_DEVICE="${T3_ROS_DEVICE:-serial}"
export TEACH_SERIAL_LOG="${T3_ROS_SERIAL_LOG:-$PWD/data/serial}"
if [[ "${1:-}" = build ]]; then
  /usr/bin/python3 -m colcon build --packages-select robot_interfaces --parallel-workers 2
  if ! /usr/bin/python3 -c 'import serial' 2>/dev/null; then
    /usr/bin/python3 -m venv --system-site-packages .venv
    .venv/bin/python -m pip install pyserial==3.5
  fi
fi
if [[ ! -r install/local_setup.bash ]]; then
  printf '%s\n' '请先执行 bash bridge.sh build 编译 ROS 2 消息。' >&2
  exit 1
fi
source install/local_setup.bash
python_bin=/usr/bin/python3
if [[ -x .venv/bin/python ]]; then
  python_bin=.venv/bin/python
fi
if [[ "${1:-}" = build ]]; then
  "$python_bin" -c 'import gateway, robot_nodes.driver, robot_nodes.task_manager, serial, bridge; print("ROS 2 桥接依赖已就绪")'
  exit 0
fi
exec "$python_bin" -u bridge.py
