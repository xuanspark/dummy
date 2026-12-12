const reductions = [50, 50, 50, 50, 50, 30]

export function jointMotion(start, target, time, speed = 5, ratio = 1) {
  // 主控 MoveJ 以绝对关节坐标计算行程，不能将两个软件限位当成同一点。
  const steps = target.map((angle, i) => angle - start[i])
  const travel = Math.max(...reductions.map((r, i) => Math.abs(steps[i]) * r))
  // 电机转速为速度参数的 0.1 倍（转/秒）；主控在两次计算中均应用模式比例。
  const armMs = travel * 1000 / (36 * speed * ratio * ratio)
  const handMs = Math.abs(steps[6] ?? 0) * 8
  const duration = Math.max(armMs, handMs)
  if (!duration) return null
  return {
    end: time + duration,
    sample(now) {
      if (now >= time + duration) return target
      const elapsed = Math.max(0, now - time)
      return steps.map((step, i) => {
        const ms = i === 6 ? handMs : armMs
        return elapsed >= ms ? target[i] : start[i] + step * (elapsed / ms)
      })
    },
  }
}
