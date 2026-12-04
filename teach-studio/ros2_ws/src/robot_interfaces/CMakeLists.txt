cmake_minimum_required(VERSION 3.8)
project(robot_interfaces)

find_package(ament_cmake REQUIRED)
find_package(rosidl_default_generators REQUIRED)
find_package(builtin_interfaces REQUIRED)

rosidl_generate_interfaces(${PROJECT_NAME}
  "msg/TeachPoint.msg"
  "msg/RobotStatus.msg"
  "msg/TaskStatus.msg"
  "srv/GetLimits.srv"
  "srv/SetParameter.srv"
  "srv/SetTeachMode.srv"
  "srv/ControlTask.srv"
  "srv/DeviceCommand.srv"
  "action/ExecuteStep.action"
  "action/ExecuteProgram.action"
  DEPENDENCIES builtin_interfaces
)

ament_export_dependencies(rosidl_default_runtime)
ament_package()
