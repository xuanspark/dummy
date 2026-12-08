from glob import glob
from setuptools import find_packages, setup


setup(
    name="robot_nodes",
    version="0.3.5",
    packages=find_packages(),
    data_files=[
        ("share/ament_index/resource_index/packages", ["resource/robot_nodes"]),
        ("share/robot_nodes", ["package.xml"]),
        ("share/robot_nodes/launch", glob("launch/*.launch.py")),
    ],
    entry_points={"console_scripts": [
        "robot_driver = robot_nodes.driver:main",
        "task_manager = robot_nodes.task_manager:main",
        "fastapi_bridge = robot_nodes.fastapi_bridge:main",
    ]},
    tests_require=["pytest"],
    license="Proprietary",
)
