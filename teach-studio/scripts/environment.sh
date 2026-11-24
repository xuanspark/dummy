#!/usr/bin/env bash
# 加载与虚拟机系统 Python 配套的 ROS 2 环境。

TEACH_ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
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

if [[ -f "$TEACH_ROOT/ros2_ws/install/setup.bash" ]]; then
  source "$TEACH_ROOT/ros2_ws/install/setup.bash"
fi
