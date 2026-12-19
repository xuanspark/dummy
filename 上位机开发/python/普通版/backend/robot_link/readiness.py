"""两版在创建任务记录之前检查同一份设备快照。"""


def require_task_ready(state):
    if not state.get("connected") or not state.get("enabled") or state.get("requires_review"):
        raise ValueError("设备尚未连接、使能或有未核对的执行结果")
    if state.get("teaching"):
        raise ValueError("请先退出示教模式再运行程序")
    if state.get("active") or state.get("queue") or state.get("active_task_id"):
        raise ValueError("设备仍有动作或队列，请等待完成")
    if state.get("simulation"):
        return
    if (state.get("fault") != "none" or state.get("state") != "NORMAL"
            or state.get("queue") != 0 or state.get("active") is not False):
        raise ValueError("设备不在正常状态，不能提交运动任务")
    nodes = state.get("nodes") or []
    if ([node.get("id") for node in nodes] != list(range(1, 8))
            or any(not node.get("online") or type(node.get("age_ms")) is not int
                   or not 0 <= node["age_ms"] <= 250 for node in nodes)):
        raise ValueError("请确认七个节点均在线且反馈有效")
