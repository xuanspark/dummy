cmake_minimum_required(VERSION 3.8)
project(robot_tests)

find_package(ament_cmake REQUIRED)
find_package(ament_cmake_pytest REQUIRED)

if(BUILD_TESTING)
  find_package(ament_cmake_ros REQUIRED)
  find_package(launch_testing_ament_cmake REQUIRED)
  add_launch_test(test/test_communication.py
    RUNNER "${ament_cmake_ros_DIR}/run_test_isolated.py"
    TIMEOUT 90
  )
  ament_add_pytest_test(test_fastapi_client test/test_fastapi_client.py)
endif()

ament_package()
