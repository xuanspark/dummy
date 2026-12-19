"""实际启动 ROS 2 进程验证通信；需要构建消息接口后运行。"""

import math
import time
import unittest
import uuid

import launch
import launch_ros.actions
import launch_testing
import launch_testing.actions
import launch_testing.asserts
import rclpy
from action_msgs.msg import GoalStatus
from rclpy.action import ActionClient
from rclpy.qos import qos_profile_sensor_data
from sensor_msgs.msg import JointState

from robot_interfaces.action import ExecuteProgram
from robot_interfaces.msg import RobotStatus, TeachPoint
from robot_interfaces.srv import ControlTask, GetLimits, SetParameter, SetTeachMode


def generate_test_description():
    return launch.LaunchDescription([
        launch_ros.actions.Node(package="robot_nodes", executable="robot_driver", output="screen",
                                parameters=[{"mode": "simulation"}]),
        launch_ros.actions.Node(package="robot_nodes", executable="task_manager", output="screen"),
        launch_testing.actions.ReadyToTest(),
    ])


class TestCommunication(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        rclpy.init()

    @classmethod
    def tearDownClass(cls):
        rclpy.shutdown()

    def setUp(self):
        self.node = rclpy.create_node("test_client_" + uuid.uuid4().hex[:8])
        self.client = ActionClient(self.node, ExecuteProgram, "/task/execute_program")
        self.assertTrue(self.client.wait_for_server(timeout_sec=10))

    def tearDown(self):
        self.client.destroy()
        self.node.destroy_node()

    def wait(self, future, timeout=8):
        rclpy.spin_until_future_complete(self.node, future, timeout_sec=timeout)
        self.assertTrue(future.done(), "ROS 2 请求未在时限内返回")
        result = future.result()
        assert result is not None, "ROS 2 请求已结束但没有返回结果"
        return result

    def until(self, predicate, timeout=5):
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline and not predicate():
            rclpy.spin_once(self.node, timeout_sec=0.02)
        self.assertTrue(predicate(), "未收到预期状态")

    def service(self, kind, name, request):
        client = self.node.create_client(kind, name)
        try:
            self.assertTrue(client.wait_for_service(timeout_sec=5))
            return self.wait(client.call_async(request))
        finally:
            self.node.destroy_client(client)

    def goal(self, dwell=0):
        return ExecuteProgram.Goal(
            task_id=uuid.uuid4().hex,
            points=[TeachPoint(
                joints_deg=[0.0, 0.0, 90.0, 0.0, 0.0, 0.0],
                hand_action="none", hand_percent=0.0, speed=5.0, dwell_ms=dwell,
            )],
            loops=1, speed_scale=1.0, start_index=0,
        )

    def test_01_topics_and_units(self):
        statuses, joints = [], []
        self.node.create_subscription(RobotStatus, "/robot/status", statuses.append, 10)
        self.node.create_subscription(JointState, "/joint_states", joints.append, qos_profile_sensor_data)
        self.until(lambda: bool(statuses and joints))
        self.assertTrue(statuses[-1].simulation)
        self.assertEqual(list(joints[-1].name), [f"joint_{index}" for index in range(1, 7)])
        self.assertAlmostEqual(joints[-1].position[2], math.pi / 2)

    def test_02_limits_and_teach_service(self):
        result = self.service(GetLimits, "/robot/get_limits", GetLimits.Request())
        self.assertEqual(list(result.lower_deg), [-170.0, -75.0, 35.0, -180.0, -100.0, -180.0])
        parameter = SetParameter.Request(node=0, name="SPEED", value=30.0)
        result = self.service(SetParameter, "/robot/set_parameter", parameter)
        self.assertTrue(result.success)
        self.assertIn("全部节点", result.message)
        for node, name, value, accepted in [
            (0, "CURRENT", 1.2, True), (0, "CURRENT", 1.201, False),
            (3, "CURRENT", 2.0, True), (4, "CURRENT", 2.0, False),
            (0, "KP", 5000.0, True), (0, "KV", 5001.0, False), (7, "KI", 1.5, False),
        ]:
            with self.subTest(node=node, name=name, value=value):
                parameter = SetParameter.Request(node=node, name=name, value=value)
                result = self.service(SetParameter, "/robot/set_parameter", parameter)
                self.assertEqual(result.success, accepted, result.message)
        try:
            result = self.service(SetTeachMode, "/robot/set_teach_mode", SetTeachMode.Request(enabled=True))
            self.assertTrue(result.success)
        finally:
            result = self.service(SetTeachMode, "/robot/set_teach_mode", SetTeachMode.Request(enabled=False))
            self.assertTrue(result.success)

    def test_03_action_feedback_and_completion(self):
        feedback = []
        request = self.goal()
        request.loops = 2
        handle = self.wait(self.client.send_goal_async(request, feedback_callback=feedback.append))
        self.assertTrue(handle.accepted)
        result = self.wait(handle.get_result_async())
        self.assertEqual(result.status, GoalStatus.STATUS_SUCCEEDED)
        self.assertEqual(result.result.completed_points, 2)
        self.assertTrue(feedback)

    def test_04_reject_invalid_goal(self):
        request = self.goal()
        points = list(request.points)
        points[0].joints_deg = [999.0, 0.0, 90.0, 0.0, 0.0, 0.0]
        request.points = points
        handle = self.wait(self.client.send_goal_async(request))
        self.assertFalse(handle.accepted)

    def test_05_pause_resume_and_stop(self):
        feedback = []
        request = self.goal(dwell=3000)
        handle = self.wait(self.client.send_goal_async(request, feedback_callback=lambda message: feedback.append(message.feedback.state)))
        self.assertTrue(handle.accepted)
        second = self.wait(self.client.send_goal_async(self.goal()))
        self.assertFalse(second.accepted)
        pause = self.service(ControlTask, "/task/control", ControlTask.Request(task_id=request.task_id, command="pause"))
        self.assertTrue(pause.accepted)
        self.until(lambda: "paused" in feedback)
        resume = self.service(ControlTask, "/task/control", ControlTask.Request(task_id=request.task_id, command="resume"))
        self.assertTrue(resume.accepted)
        stop = self.service(ControlTask, "/task/control", ControlTask.Request(task_id=request.task_id, command="stop"))
        self.assertTrue(stop.accepted)
        result = self.wait(handle.get_result_async())
        self.assertEqual(result.status, GoalStatus.STATUS_ABORTED)
        self.assertEqual(result.result.state, "stopped")

    def test_06_action_cancel(self):
        handle = self.wait(self.client.send_goal_async(self.goal(dwell=3000)))
        self.assertTrue(handle.accepted)
        self.assertTrue(self.wait(handle.cancel_goal_async()).goals_canceling)
        result = self.wait(handle.get_result_async())
        self.assertEqual(result.status, GoalStatus.STATUS_CANCELED)


@launch_testing.post_shutdown_test()
class TestShutdown(unittest.TestCase):
    def test_exit_codes(self, proc_info):
        launch_testing.asserts.assertExitCodes(proc_info)
