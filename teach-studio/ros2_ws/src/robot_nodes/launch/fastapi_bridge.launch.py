"""启动 ROS 2 到 FastAPI 的桥接节点。"""

from launch import LaunchDescription
from launch.actions import DeclareLaunchArgument
from launch.substitutions import LaunchConfiguration
from launch_ros.actions import Node


def generate_launch_description():
    return LaunchDescription([
        DeclareLaunchArgument("base_url", default_value="http://127.0.0.1:8016"),
        Node(
            package="robot_nodes",
            executable="fastapi_bridge",
            output="screen",
            parameters=[{"base_url": LaunchConfiguration("base_url")}],
        ),
    ])
