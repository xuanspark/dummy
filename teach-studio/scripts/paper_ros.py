"""记录真实DDS消息、服务及Action，设备侧为模拟驱动。"""

import argparse
from collections import defaultdict
from datetime import datetime, timezone
import json
from pathlib import Path
import statistics
import threading
import time

import rclpy
from rclpy.action import ActionClient
from rclpy.executors import MultiThreadedExecutor
from rclpy.node import Node
from rclpy.qos import qos_profile_sensor_data
from rosidl_runtime_py.convert import message_to_ordereddict
from sensor_msgs.msg import JointState
from robot_interfaces.msg import RobotStatus, TaskStatus, TeachPoint
from robot_interfaces.srv import GetLimits, SetParameter, SetTeachMode, ControlTask
from robot_interfaces.action import ExecuteProgram


class Probe(Node):
    def __init__(self, folder):
        super().__init__("paper_probe")
        self.folder = Path(folder)
        self.folder.mkdir(parents=True, exist_ok=True)
        self.output = (self.folder / "ros.jsonl").open("x", encoding="utf-8", buffering=1)
        self.lock = threading.Lock()
        self.samples = defaultdict(list)
        for name, kind in [("/joint_states", JointState), ("/robot/status", RobotStatus), ("/task/status", TaskStatus)]:
            self.create_subscription(kind, name, lambda msg, topic=name: self.receive(topic, msg),
                                     qos_profile_sensor_data if kind == JointState else 100)

    def write(self, **record):
        record["recorded_at"] = datetime.now(timezone.utc).isoformat()
        with self.lock:
            self.output.write(json.dumps(record, ensure_ascii=False) + "\n")

    def receive(self, topic, message):
        received = self.get_clock().now().nanoseconds
        stamp = message.header.stamp if topic == "/joint_states" else message.stamp
        published = stamp.sec * 1_000_000_000 + stamp.nanosec
        delay = (received-published)/1_000_000
        with self.lock:
            self.samples[topic].append((received, delay))
            index = len(self.samples[topic])
        self.write(kind="topic", topic=topic, receive_index=index, source_sequence=None,
                   publish_ns=published, receive_ns=received, latency_ms=delay,
                   message=message_to_ordereddict(message))

    def future(self, future, timeout=10):
        event = threading.Event()
        future.add_done_callback(lambda _: event.set())
        if not event.wait(timeout):
            raise TimeoutError("等待ROS响应超时")
        result = future.result()
        if result is None:
            raise RuntimeError("ROS 请求已结束但没有返回结果")
        return result

    def service(self, name, kind, request):
        client = self.create_client(kind, name)
        if not client.wait_for_service(timeout_sec=5):
            raise TimeoutError(name)
        start = time.perf_counter()
        sent = time.time_ns()
        response = self.future(client.call_async(request))
        self.write(kind="service", name=name, request=message_to_ordereddict(request),
                   response=message_to_ordereddict(response), sent_ns=sent, received_ns=time.time_ns(),
                   latency_ms=(time.perf_counter()-start)*1000)
        self.destroy_client(client)

    def measure_services(self):
        for _ in range(10):
            self.service("/robot/get_limits", GetLimits, GetLimits.Request())
        for enabled in [True, False]*3:
            self.service("/robot/set_teach_mode", SetTeachMode, SetTeachMode.Request(enabled=enabled))
        self.service("/robot/set_parameter", SetParameter,
                     SetParameter.Request(node=1, name="SPEED", value=30.0))
        self.service("/robot/set_parameter", SetParameter,
                     SetParameter.Request(node=8, name="SPEED", value=30.0))
        self.service("/task/control", ControlTask,
                     ControlTask.Request(task_id="missing", command="pause"))

    def action(self, cancel=False):
        client = ActionClient(self, ExecuteProgram, "/task/execute_program")
        if not client.wait_for_server(timeout_sec=5):
            raise TimeoutError("Action不可用")
        task_id = "paper-action-cancel" if cancel else "paper-action-success"
        point = TeachPoint(joints_deg=[0.0, 0.0, 90.0, 0.0, 0.0, 0.0],
                           hand_action="none", speed=5.0, dwell_ms=1500 if cancel else 100)
        goal = ExecuteProgram.Goal(task_id=task_id, points=[point]*3, loops=1, speed_scale=1.0)
        self.write(kind="action_goal", task_id=task_id, goal=message_to_ordereddict(goal))
        start = time.perf_counter()
        handle = self.future(client.send_goal_async(goal, feedback_callback=lambda packet: self.write(
            kind="action_feedback", task_id=task_id, feedback=message_to_ordereddict(packet.feedback))))
        self.write(kind="action_accept", task_id=task_id, accepted=handle.accepted)
        if not handle.accepted:
            raise RuntimeError("Action被拒绝")
        result_future = handle.get_result_async()
        if cancel:
            time.sleep(0.4)
            response = self.future(handle.cancel_goal_async())
            self.write(kind="action_cancel", task_id=task_id, response=message_to_ordereddict(response))
        result = self.future(result_future)
        self.write(kind="action_result", task_id=task_id, elapsed_s=time.perf_counter()-start,
                   result=message_to_ordereddict(result))
        client.destroy()

    def summarize(self):
        summary = {}
        for topic, rows in self.samples.items():
            delays = [row[1] for row in rows]
            intervals = [(b[0]-a[0])/1e6 for a, b in zip(rows, rows[1:])]
            summary[topic] = dict(count=len(rows), mean_latency_ms=statistics.mean(delays),
                                  max_latency_ms=max(delays), min_latency_ms=min(delays),
                                  observed_hz=1000/statistics.mean(intervals) if intervals else None,
                                  max_receive_gap_ms=max(intervals) if intervals else None,
                                  lost_messages=None, loss_reason="消息未提供发送端序号或总发送计数")
        (self.folder / "ros-summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
        print(json.dumps(summary, ensure_ascii=False), flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--folder", required=True)
    parser.add_argument("--seconds", type=float, default=60)
    args = parser.parse_args()
    rclpy.init()
    probe = Probe(args.folder)
    executor = MultiThreadedExecutor(num_threads=3)
    executor.add_node(probe)
    thread = threading.Thread(target=executor.spin, daemon=True)
    thread.start()
    try:
        time.sleep(2)
        probe.measure_services()
        probe.action()
        probe.action(cancel=True)
        time.sleep(args.seconds)
    finally:
        executor.shutdown()
        thread.join()
        probe.summarize()
        probe.output.close()
        probe.destroy_node()
        rclpy.shutdown()


if __name__ == "__main__":
    main()
