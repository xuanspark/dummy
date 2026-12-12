import { Matrix4 } from 'three/src/math/Matrix4.js'
import { Box3 } from 'three/src/math/Box3.js'
import { Vector3 } from 'three/src/math/Vector3.js'

// 基准点位于 J1 轴线上。J2 在 −75°～90° 内，肘心高度为 110～256 mm。
export const pivot = new Vector3(0, 35, 183)

// 在投影空间检查边界，分别计算两侧夹指，避免手爪张开时漏算。
export function projectedBounds(projection, matrices, meshes) {
  const scene = new Box3()
  const part = new Box3()
  const projected = matrices.map(matrix => new Matrix4().multiplyMatrices(projection, matrix))
  for (const { group, box } of meshes) {
    scene.union(part.copy(box).applyMatrix4(projected[group]))
  }
  return scene
}

// 以底座安装中心为锚点。提前留出缓动距离，快速拖动时优先保证本帧完整。
export function fitCloseUp(projection, matrices, meshes, previous, elapsed) {
  const { min, max } = projectedBounds(projection, matrices, meshes)
  const anchor = new Vector3(0, 35, 0).applyMatrix4(matrices[0]).applyMatrix4(projection)
  const limit = edge => Math.min(1,
    (edge - anchor.x) / (max.x - anchor.x),
    (edge + anchor.x) / (anchor.x - min.x),
    (edge - anchor.y) / (max.y - anchor.y),
    (edge + anchor.y) / (anchor.y - min.y))
  const target = limit(0.96)
  const duration = target < previous ? 55 : 120
  const eased = target + (previous - target) * Math.exp(-elapsed / duration)
  const scale = Math.abs(eased - target) < 0.001 ? target : Math.min(eased, limit(0.985))
  const shift = 1 - scale
  projection.premultiply(new Matrix4().set(
    scale, 0, 0, anchor.x * shift,
    0, scale, 0, anchor.y * shift,
    0, 0, 1, 0,
    0, 0, 0, 1,
  ))
  return { scale, pending: scale !== target }
}

// 腕心到张开夹指最远顶点不足 153 mm，腕心绕肘心旋转。
export const wristRadius = 153
const reach = Math.hypot(0.7, 115, 52) + wristRadius
const radial = 35 + 146 + reach
const vertical = 73 + reach
const sphere = Math.hypot(35 + 146, 73) + reach

// 只依赖视角和画布比例。取圆柱与外接球两种投影上界中较小者。
export function fixedProjection(aspect, pitch, zoom, closeUp = false) {
  const upright = vertical * Math.abs(Math.cos(pitch)) + radial * Math.abs(Math.sin(pitch))
  // 夹指全开时，休息到工作姿态的侧视包围盒为 Y[-266,195]、Z[-23,362] mm。
  const halfHeight = closeUp
    ? Math.max(206, 244 / aspect)
    : Math.max(Math.min(sphere, upright), radial / aspect) * 1.015
  const h = halfHeight / zoom
  const w = h * aspect
  return new Matrix4().makeOrthographic(-w, w, h, -h, -1000, 1000)
}
const sideView = new Matrix4().set(
  0, 1, 0, 0,
  0, 0, 1, 0,
  1, 0, 0, 0,
  0, 0, 0, 1,
)
const center = new Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z)
const closeCenter = new Matrix4().makeTranslation(0, 35, -170)

// 直接组合旋转矩阵，俯仰跨过正上方、正下方时不翻转相机的上方向。
export function orbitView(yaw, pitch, closeUp = false) {
  return new Matrix4().makeRotationX(pitch)
    .multiply(sideView)
    .multiply(new Matrix4().makeRotationZ(-yaw))
    .multiply(closeUp ? closeCenter : center)
}
