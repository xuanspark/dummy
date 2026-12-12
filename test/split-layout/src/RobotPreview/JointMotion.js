import { jointLimits } from '../../runtime/api.js'

// 仅对覆盖整周的轴处理等价角。有限行程轴不得抄近路穿过禁区。
function delta(index, start, end) {
  const [min, max] = jointLimits[index]
  const diff = end - start
  if (max - min !== 360 || Math.abs(diff) <= 180) return diff
  return diff - Math.sign(diff) * 360
}

export function jointMotion(start, target, time) {
  const steps = target.map((angle, i) => delta(i, start[i], angle))
  const duration = Math.max(...steps.map(Math.abs)) * 5
  if (!duration) return null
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
