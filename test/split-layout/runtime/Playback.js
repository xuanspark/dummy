import { jointMotion } from '../src/RobotPreview/JointMotion.js'

// 只保存当前段和后续指令，循环程序按需读取下一点。
export function createPlayback(status) {
  const pending = []
  let segment
  let pausedAt

  function begin(now) {
    const item = pending[0]
    const point = item.points[item.index % item.points.length]
    const start = [...status.joints_deg, status.hand_percent]
    const hand = { open: 100, close: 0, percent: point.hand_percent }[point.hand_action]
    const target = [...(point.joints_deg ?? status.joints_deg), hand ?? status.hand_percent]
    const motion = jointMotion(start, target, now, point.speed)
    const end = (motion?.end ?? now) + (point.dwell_ms ?? 0)
    segment = { target, motion, end, delay: 0 }
    status.active = true
    if (item.task) {
      item.task.current_loop = 1 + Math.floor(item.index / item.points.length)
      item.task.current_index = item.index % item.points.length
    }
  }

  function tick(now = performance.now()) {
    if (!segment || pausedAt != null) return
    const item = pending[0]
    const pose = segment.motion?.sample(now - segment.delay) ?? segment.target
    status.joints_deg = pose.slice(0, 6)
    status.hand_percent = pose[6]
    if (now < segment.end) return
    item.index++
    if (item.task) item.task.completed_points = item.index
    if (item.index === item.total) {
      pending.shift()
      item.done()
    }
    segment = null
    status.active = pending.length > 0
    status.queue = Math.max(0, pending.length - 1)
    if (status.active) begin(now)
  }

  function enqueue(points, done, task) {
    pending.push({ points, done, task, index: 0, total: task?.total_points ?? points.length })
    status.queue = pending.length - 1
    if (!segment) {
      const now = performance.now()
      begin(now)
      tick(now)
    }
  }

  function pause() {
    pausedAt = performance.now()
  }
  function resume() {
    if (pausedAt == null) return
    const delay = performance.now() - pausedAt
    segment.end += delay
    segment.delay += delay
    pausedAt = null
  }
  function clear() {
    pending.length = 0
    segment = null
    pausedAt = null
    status.active = false
    status.queue = 0
  }
  return { enqueue, tick, pause, resume, clear }
}
