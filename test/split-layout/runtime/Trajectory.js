import { newPoint, jointLimits } from './api.js'

// 单调时钟仅累计有效录制区间，原始采样与可编辑的执行点分开保存。
export function createTrajectory(period, origin) {
  if (!Number.isInteger(period) || period < 50 || period > 2000) {
    throw new Error('采样周期须为 50～2000 毫秒的整数')
  }
  const raw = []
  const points = []
  let previous = origin
  function sample(status, elapsed) {
    if (!status.simulation || !status.connected || !status.teaching || status.state !== 'NORMAL' ||
        status.fault !== 'none' || status.requires_review || !Number.isFinite(status.status_age_ms) ||
        status.status_age_ms > period * 2 || status.nodes?.length !== 7 || status.nodes.some(node => !node.online) ||
        status.joints_deg?.length !== 6 || !status.joints_deg.every(Number.isFinite) ||
        status.joints_deg.some((v, i) => v < jointLimits[i][0] || v > jointLimits[i][1]) ||
        !status.hand_online || !Number.isFinite(status.hand_percent) || status.hand_percent < 0 || status.hand_percent > 100) {
      throw new Error('七通道反馈无效，录制已暂停')
    }
    const time_ms = Math.round(elapsed)
    const dt = time_ms - (raw.at(-1)?.time_ms ?? 0)
    const joints_deg = [...status.joints_deg]
    const hand_percent = status.hand_percent
    const travel = Math.max(...joints_deg.map((v, i) =>
      Math.abs(v - previous.joints_deg[i]) * (i === 5 ? 30 : 50)))
    const same = travel < 0.001 && hand_percent === previous.hand_percent
    if (raw.length && dt === 0 && same) return
    raw.push({ time_ms, joints_deg, hand_percent })
    if (points.length && same) {
      points.at(-1).dwell_ms += dt
      return
    }
    const speed = travel ? Math.min(100, Math.max(0.1, travel * 1000 / (36 * Math.max(1, dt)))) : 5
    previous = { ...newPoint(), time_ms, joints_deg: [...joints_deg], hand_percent,
      hand_action: 'percent', speed: Math.round(speed * 100) / 100 }
    points.push(previous)
  }
  return { period, raw, points, sample }
}
