"""ROS 2 与独立业务模型之间的转换。"""

import threading

import rclpy
from rclpy.executors import ExternalShutdownException, MultiThreadedExecutor

from robot_core.models import Point
from robot_interfaces.msg import TeachPoint


def point_from_message(message):
    return Point(
        tuple(message.joints_deg), message.hand_action, message.hand_percent,
        message.speed, message.dwell_ms,
    )


def point_to_message(point):
    return TeachPoint(
        joints_deg=list(point.joints_deg), hand_action=point.hand_action,
        hand_percent=float(point.hand_percent), speed=float(point.speed), dwell_ms=point.dwell_ms,
    )


def await_future(future, timeout=5.0):
    """由其他执行器线程处理响应，不在回调内递归 spin。"""
    event = threading.Event()
    future.add_done_callback(lambda _: event.set())
    if not event.wait(timeout):
        raise TimeoutError("ROS 2 请求超时，结果待核对")
    result = future.result()
    if result is None:
        raise RuntimeError("ROS 2 请求已结束但没有返回结果，请核对取消或关闭状态")
    return result


def spin_node(node_type, args=None):
    rclpy.init(args=args)
    node = node_type()
    executor = MultiThreadedExecutor(num_threads=6)
    executor.add_node(node)
    try:
        executor.spin()
    except (KeyboardInterrupt, ExternalShutdownException):
        pass
    finally:
        node.prepare_shutdown()
        executor.shutdown(timeout_sec=10)
        node.destroy_node()
        rclpy.try_shutdown()
