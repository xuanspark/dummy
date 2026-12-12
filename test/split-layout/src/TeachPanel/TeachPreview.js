import { sample, timing } from '../Live/Feedback.js'

// 两个页面共用同一份实测姿态。断流只改变新鲜度，不用程序点位填补。
export function receivePose(previous, robot) {
  const next = sample(robot)
  if (!next) return { ...previous, remaining: 0, interval: null }
  const tick = timing(previous.device, robot)
  if (!tick) return null
  return {
    device: robot,
    pose: next.pose,
    interval: previous.remaining ? tick.interval : null,
    remaining: next.remaining,
  }
}
