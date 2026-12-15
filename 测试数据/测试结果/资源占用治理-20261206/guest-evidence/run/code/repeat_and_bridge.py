"""低速实机专项：手爪重复目标及桥接暂停恢复；通过既有采集器保留原件。"""

import argparse
from pathlib import Path
import sys
import time

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from paper_ros_bench import Bench


def repeat(bench):
    before = bench.call("GET", "/api/device/logs")
    task_id = bench.submit(
        "重复手爪目标", [bench.point(0, 30), bench.point(2, 30), bench.point(0, 60)], loops=2
    )
    result = bench.wait_task(task_id)
    assert result["state"] == "succeeded", result
    state = bench.wait_status(lambda value: value.get("active_task_id") is None)
    after = bench.call("GET", f"/api/device/logs?after={before['cursor']}")
    hand_commands = [
        row for row in after["entries"]
        if row["direction"] == "tx" and "!HD_POS " in row["text"]
    ]
    bench.event("repeated_hand_result", task_id=task_id, result=result, status=state,
                hand_commands=hand_commands, hand_command_count=len(hand_commands),
                passed=len(hand_commands) == 4)
    assert len(hand_commands) == 4, hand_commands


def bridge_pause(bench):
    import rclpy
    from robot_interfaces.srv import ControlTask

    rclpy.init()
    node = rclpy.create_node("resource_bridge_control_probe")
    client = node.create_client(ControlTask, "/bridge/task_control")
    task_id = None
    try:
        assert client.wait_for_service(timeout_sec=5), "桥接控制服务未就绪"
        first = bench.point(2)
        first["speed"] = 0.5
        task_id = bench.submit("桥接暂停恢复", [first, bench.point(0)])
        moving = bench.wait_status(lambda value: value.get("active"), timeout=8)
        bench.event("bridge_before_pause", status=moving)
        for command in ("pause", "resume"):
            request = ControlTask.Request(task_id=task_id, command=command)
            started = time.monotonic()
            future = client.call_async(request)
            rclpy.spin_until_future_complete(node, future, timeout_sec=8)
            assert future.done() and future.result() is not None, "桥接控制应答超时"
            response = future.result()
            assert response is not None, "桥接控制没有返回结果"
            bench.event("bridge_control", command=command, task_id=task_id,
                        accepted=response.accepted, message=response.message,
                        elapsed_ms=(time.monotonic() - started) * 1000)
            assert response.accepted, response.message
            if command == "pause":
                task = bench.wait_task(task_id, {"paused"})
                state = bench.wait_status(lambda value: value.get("state") == "PAUSED")
                bench.event("bridge_paused", task=task, status=state)
                assert state["state"] == "PAUSED", state
                time.sleep(0.5)
        result = bench.wait_task(task_id)
        assert result["state"] == "succeeded", result
        bench.event("bridge_pause_result", task_id=task_id, result=result, passed=True,
                    status=bench.wait_status(lambda value: value.get("active_task_id") is None))
    finally:
        node.destroy_node()
        rclpy.shutdown()


def main():
    parser = argparse.ArgumentParser(description="后台低速实机专项")
    parser.add_argument("scenario", choices=("repeat", "bridge_pause"))
    parser.add_argument("--folder", required=True)
    args = parser.parse_args()
    bench = Bench("http://127.0.0.1:8018", args.folder)
    try:
        bench.ready(enabled=True)
        (repeat if args.scenario == "repeat" else bridge_pause)(bench)
        bench.event("scenario_completed", scenario=args.scenario, passed=True)
    except BaseException as error:
        bench.event("scenario_failed", scenario=args.scenario, passed=False, error=str(error))
        try:
            bench.event("failure_emergency_stop", result=bench.command("!STOP"))
        except Exception as stop_error:
            bench.event("failure_emergency_stop_unconfirmed", error=str(stop_error))
        raise
    finally:
        bench.output.close()
        bench.events.close()


if __name__ == "__main__":
    main()
