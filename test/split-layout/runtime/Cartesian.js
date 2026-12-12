import { Matrix4 } from 'three/src/math/Matrix4.js'
import { jointLimits } from './api.js'

const rad = Math.PI / 180
const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle))
const rotateZ = angle => new Matrix4().makeRotationZ(angle)
const rotateY = angle => new Matrix4().makeRotationY(angle)

// 对应主控的 DH 参数，输入为毫米和角度。仅求离线动画终点。
export function solvePose([x, y, z, a, b, c], current) {
  const rotation = rotateZ(c * rad).multiply(rotateY(b * rad))
    .multiply(new Matrix4().makeRotationX(a * rad))
  const m = rotation.elements
  const wx = x - 62.5 * m[8]
  const wy = y - 62.5 * m[9]
  const down = 134 - z + 62.5 * m[10]
  const length = Math.hypot(52, 117)
  let best, cost = Infinity
  for (const side of [1, -1]) {
    const base = Math.hypot(wx, wy) < 1e-8 ? current[0] * rad : Math.atan2(side * wy, side * wx)
    const reach = side * Math.hypot(wx, wy) - 35
    const cosine = (reach ** 2 + down ** 2 - 146 ** 2 - length ** 2) / (2 * 146 * length)
    if (Math.abs(cosine) > 1 + 1e-9) continue
    const bend = Math.acos(Math.min(1, Math.max(-1, cosine)))
    for (const elbow of [bend, -bend]) {
      const shoulder = Math.atan2(down, reach) -
        Math.atan2(length * Math.sin(elbow), 146 + length * Math.cos(elbow))
      const j2 = wrap(shoulder + Math.PI / 2)
      const j3 = wrap(elbow - Math.atan2(-117, -52) - Math.PI / 2)
      const wrist = rotateY(-j2 - j3).multiply(rotateZ(-base)).multiply(rotation).elements
      const sine = Math.hypot(wrist[8], wrist[9])
      for (const sign of [1, -1]) {
        const j4 = sine < 1e-8 ? current[3] * rad : Math.atan2(sign * wrist[9], sign * wrist[8])
        const j5 = Math.atan2(sign * sine, wrist[10])
        const j6 = sine < 1e-8 ? wrap(Math.atan2(wrist[1], wrist[0]) - j4)
          : Math.atan2(sign * wrist[6], -sign * wrist[2])
        const angles = [base, j2, j3, j4, j5, j6].map(v => Math.round(v / rad * 1e6) / 1e6)
        if (angles.some((v, i) => v < jointLimits[i][0] || v > jointLimits[i][1])) continue
        const distance = Math.max(...angles.map((v, i) => Math.abs(v - current[i])))
        if (distance < cost) { cost = distance; best = angles }
      }
    }
  }
  if (!best) throw new Error('该笛卡尔目标没有符合关节限位的离线解')
  return best
}
