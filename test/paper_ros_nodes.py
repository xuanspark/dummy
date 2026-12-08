"""运行真实ROS驱动及调度节点，额外记录任务与串口事务的对应关系。"""

import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import threading
import time

import rclpy
from rclpy.executors import ExternalShutdownException, MultiThreadedExecutor
from rclpy.node import Node
from robot_interfaces.msg import RobotStatus, TaskStatus
from robot_nodes.driver import DriverNode
from robot_nodes.task_manager import TaskManagerNode


VERSION = "1.1.1"


class Evidence:
    def __init__(self, folder):
        self.folder = Path(folder)
        self.folder.mkdir(parents=True, exist_ok=False)
        self.stream = (self.folder / "ros_events.jsonl").open("x", encoding="utf-8", buffering=1)
        self.lock = threading.RLock()
        self.sequence = 0

    def record(self, event, **fields):
        with self.lock:
            self.sequence += 1
            row = {
                "seq": self.sequence,
                "at": datetime.now(timezone.utc).isoformat(),
                "monotonic_ns": time.monotonic_ns(),
                "event": event,
                **fields,
            }
            self.stream.write(json.dumps(row, ensure_ascii=False, allow_nan=False) + "\n")


class EvidenceDriver(DriverNode):
    def __init__(self, evidence):
        self.evidence = evidence
        super().__init__()

    def execute(self, goal_handle):
        request = goal_handle.request
        point = request.point
        self.evidence.record(
            "driver_action_start", task_id=request.task_id,
            goal_uuid=bytes(goal_handle.goal_id.uuid).hex(),
            joints_deg=list(point.joints_deg), hand_action=point.hand_action,
            hand_percent=point.hand_percent, speed=point.speed,
            speed_scale=request.speed_scale,
        )
        result = super().execute(goal_handle)
        self.evidence.record(
            "driver_action_result", task_id=request.task_id,
            goal_uuid=bytes(goal_handle.goal_id.uuid).hex(),
            success=result.success, message=result.message, status=self.robot.snapshot(),
        )
        return result

    def device_operation(self, request, response):
        self.evidence.record(
            "device_service_request", operation=request.operation,
            payload=json.loads(request.payload_json or "{}"),
        )
        response = super().device_operation(request, response)
        if response.success and request.operation == "connect":
            from robot_link import SerialRobot

            if not isinstance(self.robot, SerialRobot):
                raise RuntimeError("串口连接成功事件对应的驱动类型不正确")
            link = self.robot.link
            if link is None:
                raise ConnectionError("串口连接成功事件缺少实际链路")
            original_begin = link.begin

            def traced_begin(command, *, source="operation"):
                item = original_begin(command, source=source)
                self.evidence.record(
                    "serial_transaction_begin", task_id=self.step_task_id,
                    transaction_id=item["id"], command=command, source=source,
                )
                return item

            link.begin = traced_begin
        self.evidence.record(
            "device_service_result", operation=request.operation,
            success=response.success, message=response.message,
            result=json.loads(response.result_json) if response.result_json else None,
        )
        return response


class EvidenceTaskManager(TaskManagerNode):
    def __init__(self, evidence):
        self.evidence = evidence
        super().__init__()

    def execute(self, goal_handle):
        request = goal_handle.request
        goal_uuid = bytes(goal_handle.goal_id.uuid).hex()
        self.evidence.record(
            "program_action_start", task_id=request.task_id, goal_uuid=goal_uuid,
            point_count=len(request.points), loops=request.loops,
        )
        result = super().execute(goal_handle)
        self.evidence.record(
            "program_action_result", task_id=request.task_id, goal_uuid=goal_uuid,
            state=result.state, completed_points=result.completed_points,
            message=result.message,
        )
        return result


class EvidenceObserver(Node):
    def __init__(self, evidence):
        super().__init__("paper_evidence_observer")
        self.evidence = evidence
        self.create_subscription(RobotStatus, "/robot/status", self.robot_status, 100)
        self.create_subscription(TaskStatus, "/task/status", self.task_status, 100)

    def robot_status(self, message):
        self.evidence.record(
            "robot_status_received", stamp_sec=message.stamp.sec,
            stamp_nanosec=message.stamp.nanosec,
            status=json.loads(message.device_json or "{}"),
        )

    def task_status(self, message):
        self.evidence.record(
            "task_status_received", task_id=message.task_id,
            stamp_sec=message.stamp.sec, stamp_nanosec=message.stamp.nanosec,
            state=message.state, point_index=message.point_index,
            loop_index=message.loop_index, completed_points=message.completed_points,
            elapsed_ms=message.elapsed_ms, message=message.message,
        )


def main():
    parser = argparse.ArgumentParser(description="ROS实机节点与原始证据采集")
    parser.add_argument("--folder", required=True)
    args = parser.parse_args()
    evidence = Evidence(args.folder)
    rclpy.init()
    driver = EvidenceDriver(evidence)
    manager = EvidenceTaskManager(evidence)
    observer = EvidenceObserver(evidence)
    executor = MultiThreadedExecutor(num_threads=10)
    nodes = (driver, manager, observer)
    for node in nodes:
        executor.add_node(node)
    evidence.record("nodes_started", version=VERSION, device_mode=driver.mode)
    try:
        executor.spin()
    except (KeyboardInterrupt, ExternalShutdownException):
        pass
    finally:
        manager.prepare_shutdown()
        driver.prepare_shutdown()
        executor.shutdown(timeout_sec=10)
        for node in reversed(nodes):
            node.destroy_node()
        rclpy.try_shutdown()
        evidence.record("nodes_closed")
        evidence.stream.close()


if __name__ == "__main__":
    main()
