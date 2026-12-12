import { jointMotion } from '../src/RobotPreview/JointMotion.js'
import { home } from './api.js'

// 只保存当前段和后续指令，循环程序按需读取下一点。
export function createPlayback(status) {
  const pending = []
  let segment
  let pausedAt

  function begin(now) {
    const item = pending[0]
    const requested = item.points[item.index % item.points.length]
    const prepare = !status.homed && (item.task || requested.requiresHome)
    const origin = !prepare && item.back?.at(-1)
    const point = prepare ? { joints_deg: home, speed: 10, homed: true } : origin || requested
    const start = [...status.joints_deg, status.hand_percent]
    const hand = { open: 100, close: 0, percent: point.hand_percent }[point.hand_action]
    const target = [...(point.joints_deg ?? status.joints_deg), hand ?? status.hand_percent]
    if (point.setSpeed) status.joint_speed = point.speed
    status.executing_speed = point.joints_deg ? point.speed ?? status.joint_speed : null
    status.motion_label = prepare ? '准备 HOME' : origin ? '返回录制起点 P0' : item.label
    const motion = jointMotion(start, target, now, status.executing_speed ?? 10,
      status.command_mode === 3 ? 0.3 : 1)
    const end = (motion?.end ?? now) + (point.dwell_ms ?? 0)
    if (item.task?.point_number) {
      const distance = start.map((v, i) => Math.abs(target[i] - v))
      const axis = distance.indexOf(Math.max(...distance))
      status.point_progress = {
        number: item.task.point_number, axis, target: target[axis], percent: 0,
        phase: prepare ? '准备 HOME' : '执行中',
      }
    } else status.point_progress = null
    segment = { target, motion, startTime: now, end, delay: 0, prepare, origin, point }
    status.active = true
    if (item.task) {
      const index = origin ? Math.max(0, item.index - 1) : item.index
      item.task.current_loop = 1 + Math.floor(index / item.points.length)
      item.task.current_index = index % item.points.length
    }
  }

  function tick(now = performance.now()) {
    if (!segment || pausedAt != null) return
    const item = pending[0]
    const pose = segment.motion?.sample(now - segment.delay) ?? segment.target
    status.joints_deg = pose.slice(0, 6)
    status.hand_percent = pose[6]
    const progress = status.point_progress
    if (progress) {
      const { motion, startTime, delay } = segment
      const elapsed = now - delay - startTime
      progress.percent = motion ? Math.min(100, Math.floor(100 * elapsed / (motion.end - startTime))) : 100
      if (progress.percent === 100 && now < segment.end) progress.phase = '停留中'
      if (now >= segment.end) {
        progress.phase = motion || item.prepared ? '已到位' : '已在该点'
        if (segment.prepare) item.prepared = true
        progress.expires = now + 2500
      }
    }
    if (now < segment.end) return
    if (segment.point.homed !== undefined) status.homed = segment.point.homed
    // 回程逐段倒序执行，不重复计数或停留。
    if (segment.prepare || segment.origin) {
      if (segment.origin) item.back.pop()
    } else {
      item.index++
      if (item.task) item.task.completed_points = item.index
      if (item.origin && item.index % item.points.length === 0 &&
          (item.index < item.total || item.returnLast)) {
        item.back = returnPath(item, item.points.length - 1)
      }
    }
    if (item.index === item.total && !item.back?.length) {
      pending.shift()
      item.done()
    }
    segment = null
    status.executing_speed = null
    status.motion_label = ''
    status.active = pending.length > 0
    status.queue = Math.max(0, pending.length - 1)
    if (status.active) begin(now)
  }

  function returnPath(item, count) {
    return [item.origin, ...item.points.slice(0, count)].map(point => ({ ...point, dwell_ms: 0 }))
  }

  function enqueue(points, done, task, label = '程序回放', origin = null, returnLast = true) {
    const item = { points, done, task, label, origin, returnLast, index: 0, total: task?.total_points ?? points.length }
    if (origin) {
      const at = point => point.joints_deg.every((angle, i) => Math.abs(angle - status.joints_deg[i]) < 0.001) &&
        (point.hand_action === 'none' || point.hand_percent === status.hand_percent)
      const index = at(origin) ? -1 : points.findLastIndex(at)
      item.back = returnPath(item, Math.max(0, index))
    }
    pending.push(item)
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
  // 可中断模式沿用当前执行速度，从当前坐标改向，保留后续队列。
  function replace(point, done) {
    pending[0].points = [{ ...point, speed: status.executing_speed, setSpeed: false }]
    pending[0].done = done
    begin(performance.now())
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
    status.executing_speed = null
    status.motion_label = ''
    status.queue = 0
    status.point_progress = null
  }
  return { enqueue, tick, pause, resume, clear, replace }
}
