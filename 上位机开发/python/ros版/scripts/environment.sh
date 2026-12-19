#!/usr/bin/env bash
# 加载与虚拟机系统 Python 配套的 ROS 2 环境。

TEACH_ROOT="${TEACH_ROOT:-$(dirname -- "${BASH_SOURCE[0]}")/..}"
TEACH_ROOT="$(cd -- "$TEACH_ROOT" && pwd)" || return 1
# Humble 的 rosidl 在部分系统无法解析中文绝对路径，部署包可使用纯英文目录。
if [[ -z "${TEACH_BACKEND:-}" ]]; then
  TEACH_BACKEND="$TEACH_ROOT/后端"
  if [[ ! -d "$TEACH_BACKEND" && -d "$TEACH_ROOT/backend" ]]; then
    TEACH_BACKEND="$TEACH_ROOT/backend"
  fi
fi
TEACH_BACKEND="$(cd -- "$TEACH_BACKEND" && pwd)" || return 1
TEACH_WS="$TEACH_BACKEND/ros2_ws"
if [[ ! -f "$TEACH_BACKEND/app/main.py" || ! -d "$TEACH_WS/src" ]]; then
  printf '未找到本版后端或 ROS 2 工作区：%s\n' "$TEACH_ROOT" >&2
  return 1
fi
TEACH_ROS_DISTRO="${TEACH_ROS_DISTRO:-${ROS_DISTRO:-humble}}"
TEACH_ROS_SETUP="/opt/ros/${TEACH_ROS_DISTRO}/setup.bash"

if [[ ! -f "$TEACH_ROS_SETUP" ]]; then
  printf '未找到 ROS 2 环境：%s\n' "$TEACH_ROS_SETUP" >&2
  return 1
fi

source "$TEACH_ROS_SETUP"
export ROS_DOMAIN_ID="${ROS_DOMAIN_ID:-26}"
# 开发机登录配置可能设置为 0；项目默认仍只在本机发现节点。
export ROS_LOCALHOST_ONLY="${TEACH_ROS_LOCALHOST_ONLY:-1}"

if [[ -f "$TEACH_WS/install/setup.bash" ]]; then
  source "$TEACH_WS/install/setup.bash"
fi
# 独立节点由系统 Python 启动，也必须使用本版驱动。
export PYTHONPATH="$TEACH_BACKEND${PYTHONPATH:+:$PYTHONPATH}"
