"""只读订阅实机ROS与HTTP桥接状态，保存原始消息，不提交运动。"""

import argparse
from collections import Counter
from datetime import datetime, timezone
import json
from pathlib import Path
import time

import rclpy
from rclpy.node import Node
from rclpy.qos import qos_profile_sensor_data
from robot_interfaces.msg import RobotStatus, TaskStatus
from rosidl_runtime_py.convert import message_to_ordereddict
from sensor_msgs.msg import JointState
from std_msgs.msg import String


def main():
    parser = argparse.ArgumentParser(description="只读记录ROS实机与桥接消息")
    parser.add_argument('--folder', required=True, type=Path)
    parser.add_argument('--duration', type=float, default=180)
    args = parser.parse_args()
    args.folder.mkdir(parents=True, exist_ok=False)
    counts = Counter()
    latest = {}
    rclpy.init()
    node = Node('live_acceptance_observer')
    subscriptions = []
    started = time.monotonic()
    try:
        with (args.folder / 'messages.jsonl').open('x', encoding='utf-8', buffering=1) as stream:
            def record(topic, message):
                counts[topic] += 1
                value = message_to_ordereddict(message)
                latest[topic] = value
                stream.write(json.dumps({
                    'at_utc': datetime.now(timezone.utc).isoformat(),
                    'monotonic_ns': time.monotonic_ns(), 'topic': topic, 'message': value,
                }, ensure_ascii=False, allow_nan=False) + '\n')

            for topic, message_type, qos in (
                ('/robot/status', RobotStatus, 10),
                ('/bridge/robot_status', RobotStatus, 10),
                ('/bridge/fastapi_health', String, 10),
                ('/joint_states', JointState, qos_profile_sensor_data),
                ('/task/status', TaskStatus, 10),
            ):
                subscriptions.append(node.create_subscription(
                    message_type, topic, lambda message, name=topic: record(name, message), qos,
                ))
            while time.monotonic() - started < args.duration:
                rclpy.spin_once(node, timeout_sec=0.05)
    finally:
        summary = {
            'elapsed_s': time.monotonic() - started,
            'counts': dict(counts), 'latest': latest,
            'robot_reports_real': latest.get('/robot/status', {}).get('simulation') is False,
            'bridge_reports_real': latest.get('/bridge/robot_status', {}).get('simulation') is False,
            'scope': 'ROS节点与HTTP桥接实机链路，不用于测量机械臂定位精度或时延',
        }
        (args.folder / 'summary.json').write_text(
            json.dumps(summary, ensure_ascii=False, allow_nan=False, indent=2) + '\n', encoding='utf-8',
        )
        node.destroy_node()
        rclpy.shutdown()
    print(json.dumps(summary, ensure_ascii=False))
    if not summary['robot_reports_real'] or not summary['bridge_reports_real']:
        raise SystemExit('未同时收到真实设备与桥接状态，不能认定实机链路通过')
    if any(counts[topic] < 2 for topic in (
        '/robot/status', '/bridge/robot_status', '/bridge/fastapi_health', '/joint_states',
    )):
        raise SystemExit('必要的ROS或桥接消息采样不足')


if __name__ == '__main__':
    main()
