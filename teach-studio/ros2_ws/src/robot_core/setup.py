from setuptools import find_packages, setup

setup(
    name="robot_core",
    version="0.3.3",
    packages=find_packages(),
    data_files=[
        ("share/ament_index/resource_index/packages", ["resource/robot_core"]),
        ("share/robot_core", ["package.xml"]),
    ],
    description="机械臂示教模型、校验与模拟调度核心",
    license="Proprietary",
)
