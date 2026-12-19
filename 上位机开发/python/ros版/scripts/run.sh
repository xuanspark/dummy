#!/usr/bin/env bash
# 单进程统一启动三个 ROS 节点与 HTTP/WebSocket 服务。
set -eo pipefail
source "$(dirname -- "${BASH_SOURCE[0]}")/environment.sh"

if [[ ! -x "$TEACH_ROOT/.venv/bin/python" || ! -f "$TEACH_ROOT/ros2_ws/install/setup.bash" ]]; then
  printf '请先执行 bash scripts/build.sh。\n' >&2
  exit 1
fi

export TEACH_RUNTIME="${TEACH_RUNTIME:-ros2_embedded}"
export TEACH_DEVICE="${TEACH_DEVICE:-serial}"
export TEACH_DB_PATH="${TEACH_DB_PATH:-$TEACH_ROOT/backend/data/teach.db}"
# systemd 不一定提供用户主目录，显式设置日志路径以保证 ROS 初始化成功。
export ROS_LOG_DIR="${ROS_LOG_DIR:-$TEACH_ROOT/artifacts/ros-log}"
mkdir -p "$ROS_LOG_DIR"
cd "$TEACH_ROOT/backend"
exec "$TEACH_ROOT/.venv/bin/python" -m uvicorn app.main:app \
  --host "${TEACH_HOST:-127.0.0.1}" --port "${TEACH_PORT:-8016}" --workers 1
