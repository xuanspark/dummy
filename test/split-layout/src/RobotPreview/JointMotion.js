import { jointLimits } from '../../runtime/api.js'

// 仅对覆盖整周的轴处理等价角。有限行程轴不得抄近路穿过禁区。
function delta(index, start, end) {
  if (index === 6) return end - start
  const [min, max] = jointLimits[index]
  const diff = end - start
  if (max - min !== 360 || Math.abs(diff) <= 180) return diff
  return diff - Math.sign(diff) * 360
}

export function jointMotion(start, target, time, speed = 5) {
  const steps = target.map((angle, i) => delta(i, start[i], angle))
  const distance = Math.max(...steps.map(Math.abs))
  if (!distance) return null
  // 演示时长保证小幅运动也有可见的中间帧，不代表实机耗时。
  const duration = Math.min(4000, Math.max(320, distance * 8 * Math.sqrt(5 / speed)))
  return {
    end: time + duration,
    sample(now) {
      if (now >= time + duration) return target
      const t = Math.max(0, (now - time) / duration)
      const progress = t * t * (3 - 2 * t)
      return steps.map((step, i) => {
        const angle = start[i] + step * progress
        if (angle > 180) return angle - 360
        if (angle < -180) return angle + 360
        return angle
      })
    },
  }
}
