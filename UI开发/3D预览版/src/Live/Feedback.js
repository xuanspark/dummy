// 仅接收串口实测逻辑关节角，节点年龄还需加上快照在后端停留的时间。
export function sample(robot) {
  const age = robot?.status_age_ms
  const joints = robot?.joints_deg
  if (robot?.simulation !== false || robot.runtime !== 'serial' || robot.connected !== true ||
      !Number.isFinite(age) || age < 0 || !Array.isArray(joints) || joints.length !== 6 ||
      !joints.every(Number.isFinite) || !Array.isArray(robot.nodes)) return null
  const ttl = id => {
    const node = robot.nodes.find(item => item?.id === id)
    return node?.online === true && Number.isFinite(node.age_ms) && node.age_ms >= 0
      ? 3000 - age - node.age_ms : 0
  }
  const remaining = Math.min(...joints.map((_, i) => ttl(i + 1)))
  if (remaining <= 0) return null
  const hand = robot.hand_percent
  const valid = robot.hand_online === true && robot.hand_calibrated === true && ttl(7) > 0 &&
    Number.isFinite(hand) && hand >= 0 && hand <= 100
  return {
    pose: [...joints, valid ? hand : null],
    remaining: valid ? Math.min(remaining, ttl(7)) : remaining,
  }
}

// 仅统计同一会话的采集间隔，心跳和乱序包不能产生新姿态。
export function timing(previous, current) {
  if (!previous || current.log_session_id !== previous.log_session_id) return {}
  if (Number.isInteger(previous.sample_seq) && Number.isInteger(current.sample_seq) &&
      current.sample_seq <= previous.sample_seq) return null
  if (!Number.isFinite(previous.sample_ms) || !Number.isFinite(current.sample_ms)) return {}
  const delta = current.sample_ms - previous.sample_ms
  if (delta < 0) return null
  return delta > 0 && delta <= 750 ? { interval: delta } : {}
}
