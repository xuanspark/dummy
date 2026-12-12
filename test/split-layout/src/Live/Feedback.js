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

// 使用采集时刻而非心跳到达时刻。只在实测帧间补间，不外推。
export function timing(previous, current) {
  if (!previous || current.log_session_id !== previous.log_session_id) return { duration: 0 }
  if (!Number.isFinite(current.sample_ms) || !Number.isFinite(previous.sample_ms) ||
      !Number.isInteger(current.sample_seq) || !Number.isInteger(previous.sample_seq)) {
    return { duration: 160 }
  }
  if (current.sample_seq <= previous.sample_seq) return null
  const delta = current.sample_ms - previous.sample_ms
  if (delta <= 0 || delta > 750) return { duration: 0 }
  const moving = current.active || current.teaching || current.operation?.state === 'waiting'
  return { interval: delta, duration: Math.min(moving ? 140 : 200, delta) }
}

export function blend(from, to, elapsed, duration = 160) {
  const part = duration > 0 ? Math.min(1, Math.max(0, elapsed / duration)) : 1
  return to.map((value, i) => value == null || from[i] == null || part === 1
    ? value : from[i] + (value - from[i]) * part)
}
