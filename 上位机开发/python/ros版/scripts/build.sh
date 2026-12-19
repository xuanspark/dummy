#!/usr/bin/env bash
# 使用系统 Python 构建 ROS 接口，独立虚拟环境安装 Web 后端。
set -eo pipefail
source "$(dirname -- "${BASH_SOURCE[0]}")/environment.sh"

command -v colcon >/dev/null || {
  printf '请先安装 python3-colcon-common-extensions。\n' >&2
  exit 1
}

cd "$TEACH_WS"
/usr/bin/python3 -m colcon build --symlink-install \
  --parallel-workers "${TEACH_BUILD_WORKERS:-2}" \
  --event-handlers console_direct+
source install/setup.bash

cd "$TEACH_ROOT"
/usr/bin/python3 -m venv --system-site-packages .venv
# Humble 的系统 pip 需更新；setuptools 上界遵循 colcon 的依赖约束。
env -u PYTHONPATH .venv/bin/python -m pip install --upgrade 'pip>=24,<27' 'setuptools>=68,<80' wheel
# 安装时不加载 colcon 的旧元数据，避免升级后虚拟环境仍残留旧版本。
cd "$TEACH_BACKEND"
env -u PYTHONPATH "$TEACH_ROOT/.venv/bin/python" -m pip install --no-build-isolation \
  -r requirements-dev.txt -e ./ros2_ws/src/robot_core -e .
cd "$TEACH_ROOT"
.venv/bin/python -c 'import rclpy, robot_interfaces, robot_nodes, robot_core, robot_link, app; print("ROS 2 与后端依赖检查通过")'

if [[ "${TEACH_BUILD_FRONTEND:-0}" == 1 ]]; then
  if [[ -d "$TEACH_ROOT/前端" ]]; then
    cd "$TEACH_ROOT/前端"
  else
    cd "$TEACH_ROOT/frontend"
  fi
  npm ci
  npm run build
fi

printf '构建完成；启动：bash scripts/run.sh\n'
