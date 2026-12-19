"""验证 ROS 请求结束、取消、超时和异常的边界。"""

import pytest

pytest.importorskip("rclpy", reason="需要真实 ROS Future 实现")

from rclpy.task import Future
from robot_nodes.common import await_future


def test_completed_future_returns_result():
    future = Future()
    response = object()
    future.set_result(response)
    assert await_future(future) is response


@pytest.mark.parametrize("canceled", [False, True])
def test_empty_or_canceled_future_raises(canceled):
    future = Future()
    if canceled:
        future.cancel()
    else:
        future.set_result(None)
    with pytest.raises(RuntimeError, match="没有返回结果"):
        await_future(future)


def test_unfinished_future_times_out():
    with pytest.raises(TimeoutError, match="请求超时"):
        await_future(Future(), timeout=0.01)


def test_failed_future_preserves_exception():
    future = Future()
    future.set_exception(ValueError("测试请求失败"))
    with pytest.raises(ValueError, match="测试请求失败"):
        await_future(future)
