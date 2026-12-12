import { Matrix4 } from 'three/src/math/Matrix4.js'
import { Vector3 } from 'three/src/math/Vector3.js'

// 取肩关节正上方的固定模型坐标为视图中心，不随夹爪或关节移动。
export const pivot = new Vector3(0, 0, 145)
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
