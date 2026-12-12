import { Matrix4 } from 'three/src/math/Matrix4.js'
import { Vector3 } from 'three/src/math/Vector3.js'

// 基准点位于 J1 轴线上。J2 在 −75°～90° 内，肘心高度为 110～256 mm。
export const pivot = new Vector3(0, 35, 183)

// 腕心到张开夹指最远顶点不足 153 mm，腕心绕肘心旋转。
export const wristRadius = 153
const reach = Math.hypot(0.7, 115, 52) + wristRadius
const radial = 35 + 146 + reach
const vertical = 73 + reach
const sphere = Math.hypot(35 + 146, 73) + reach

// 只依赖视角和画布比例。取圆柱与外接球两种投影上界中较小者。
export function fixedProjection(aspect, pitch, zoom, closeUp = false, alignBase = false) {
  const upright = vertical * Math.abs(Math.cos(pitch)) + radial * Math.abs(Math.sin(pitch))
  // 夹指全开时，休息到工作姿态的侧视包围盒为 Y[-266,195]、Z[-23,362] mm。
  // 双栏以 J1 为中心，取景宽度随画布从 1009 增至 1059，保持模型比例。
  const halfWidth = alignBase ? (244 + 2 * pivot.y) * 1059 / 1009 : 244
  const halfHeight = closeUp
    ? Math.max(206, halfWidth / aspect)
    : Math.max(Math.min(sphere, upright), radial / aspect) * 1.015
  const h = halfHeight / zoom
  const w = h * aspect
  // 底座最低点为 -23.5 mm。正视近景底部留 0.45%，俯仰时平滑回到居中取景。
  const shift = closeUp && alignBase
    ? Math.max(0, h * 0.991 - (closeHeight + 23.5)) * Math.max(0, Math.cos(pitch)) ** 4
    : 0
  return new Matrix4().makeOrthographic(-w, w, h + shift, -h + shift, -1000, 1000)
}
const sideView = new Matrix4().set(
  0, 1, 0, 0,
  0, 0, 1, 0,
  1, 0, 0, 0,
  0, 0, 0, 1,
)
const center = new Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z)
const closeHeight = 170
const closeCenter = new Matrix4().makeTranslation(0, 35, -closeHeight)
const baseCenter = new Matrix4().makeTranslation(-pivot.x, -pivot.y, -closeHeight)

// 直接组合旋转矩阵，俯仰跨过正上方、正下方时不翻转相机的上方向。
export function orbitView(yaw, pitch, closeUp = false, alignBase = false) {
  return new Matrix4().makeRotationX(pitch)
    .multiply(sideView)
    .multiply(new Matrix4().makeRotationZ(-yaw))
    .multiply(closeUp ? (alignBase ? baseCenter : closeCenter) : center)
}
