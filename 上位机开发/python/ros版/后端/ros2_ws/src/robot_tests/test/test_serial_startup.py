"""验证未连接串口时仍能发布真实模式的ROS状态；不打开任何串口。"""

import os
import time
import unittest

import rclpy
from rclpy.executors import SingleThreadedExecutor
from robot_interfaces.msg import RobotStatus
from robot_nodes.driver import DriverNode
from robot_link import SerialRobot


class SerialStartupTests(unittest.TestCase):
    def test_disconnected_driver_publishes_float_joint_array(self):
        previous = os.environ.get("TEACH_DEVICE")
        os.environ["TEACH_DEVICE"] = "serial"
        rclpy.init()
        driver = observer = executor = None
        try:
            driver = DriverNode()
            observer = rclpy.create_node("serial_startup_test_observer")
            received = []
            observer.create_subscription(RobotStatus, "/robot/status", received.append, 10)
            executor = SingleThreadedExecutor()
            executor.add_node(driver)
            executor.add_node(observer)
            deadline = time.monotonic() + 5
            while not received and time.monotonic() < deadline:
                executor.spin_once(timeout_sec=0.05)
            self.assertTrue(received, "未连接设备时也应持续发布状态")
            self.assertFalse(received[-1].simulation)
            self.assertFalse(received[-1].connected)
            self.assertEqual(list(received[-1].joints_deg), [0.0, 0.0, 90.0, 0.0, 0.0, 0.0])
            self.assertTrue(all(isinstance(value, float) for value in received[-1].joints_deg))
            assert isinstance(driver.robot, SerialRobot)
            self.assertIsNone(driver.robot.link, "启动状态发布不得隐式连接串口")
        finally:
            if driver:
                driver.prepare_shutdown()
            if executor:
                executor.shutdown(timeout_sec=5)
            for node in (observer, driver):
                if node:
                    node.destroy_node()
            rclpy.try_shutdown()
            if previous is None:
                os.environ.pop("TEACH_DEVICE", None)
            else:
                os.environ["TEACH_DEVICE"] = previous


if __name__ == "__main__":
    unittest.main(verbosity=2)
