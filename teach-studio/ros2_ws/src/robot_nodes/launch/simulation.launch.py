"""启动 ROS 2 模拟驱动与调度；网关和 FastAPI 桥接按文档另行启动。"""

from launch import LaunchDescription
from launch_ros.actions import Node


def generate_launch_description():
    return LaunchDescription([
        Node(package="robot_nodes", executable="robot_driver", output="screen"),
        Node(package="robot_nodes", executable="task_manager", output="screen"),
    ])
