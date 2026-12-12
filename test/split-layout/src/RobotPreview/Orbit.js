import { Matrix4 } from 'three/src/math/Matrix4.js'
import { Vector3 } from 'three/src/math/Vector3.js'

// 在工作位夹指和休息位肘部之间选取固定中心，给两侧留出边距。
export const pivot = new Vector3(0, -36, 145)
const sideView = new Matrix4().set(
  0, 1, 0, 0,
  0, 0, 1, 0,
  1, 0, 0, 0,
  0, 0, 0, 1,
)
const center = new Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z)

// 直接组合旋转矩阵，俯仰跨过正上方、正下方时不翻转相机的上方向。
export function orbitView(yaw, pitch) {
  return new Matrix4().makeRotationX(pitch)
    .multiply(sideView)
    .multiply(new Matrix4().makeRotationZ(-yaw))
    .multiply(center)
}
