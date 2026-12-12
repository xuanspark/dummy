import { sample, timing } from '../Live/Feedback.js'

// 只有后端明确关闭串口才退出实机模式，心跳超时不能代替断开操作。
export function receivePose(previous, robot) {
  const serial = robot?.runtime === 'serial' && robot.simulation === false
  if (serial && robot.connected === false && robot.port_open === false) {
    return { live: false, pose: null, remaining: 0, interval: null }
  }
  const attached = serial && (robot.connected === true || robot.port_open === true)
  const next = sample(robot)
  if (!next) return { ...previous, live: attached || !!previous.live, remaining: 0, interval: null }
  const tick = timing(previous.device, robot)
  if (!tick) return null
  return {
    live: true,
    device: robot,
    pose: next.pose,
    interval: previous.remaining ? tick.interval : null,
    remaining: next.remaining,
  }
}

export function previewStatus(live, measured, offline, draft) {
  if (live) return measured
  if (offline.active || offline.active_task_id || offline.teaching || offline.state !== 'NORMAL') return offline
  return draft ?? offline
}

export function pointPose(rows, index, opening, limits) {
  const angles = rows[index]?.joints_deg
  if (!Array.isArray(angles) || angles.length !== 6) return null
  // 空白开度沿用上一条有效指令，零开度不能当成空白。
  for (let i = index; i >= 0; i--) {
    const point = rows[i]
    if (!point.hand_action || point.hand_action === 'none') continue
    opening = point.hand_action === 'open' ? 100 : point.hand_action === 'close' ? 0 : point.hand_percent
    break
  }
  const target = [...angles, opening]
  return target.every((v, i) => Number.isFinite(v) && v >= limits[i][0] && v <= limits[i][1]) ? target : null
}
