import { sample, timing } from '../Live/Feedback.js'

// 只有后端明确关闭串口才退出实机模式，心跳超时不能代替断开操作。
export function receivePose(previous, robot) {
  const serial = robot?.runtime === 'serial' && robot.simulation === false
  if (serial && robot.connected === false && robot.port_open === false) {
    return { live: false, pose: null, remaining: 0, interval: null }
  }
  const next = sample(robot)
  // 串口句柄可能在设备断开后仍然存在；首帧有效读数之前继续显示离线模型。
  if (!next) return { ...previous, live: previous.pose != null, remaining: 0, interval: null }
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
