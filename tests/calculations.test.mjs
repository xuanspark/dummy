import test from 'node:test'
import assert from 'node:assert/strict'
import {
  calculateAcceleration,
  calculatePidv,
  validateAccelerationForm,
  validatePidvForm,
} from '../src/utils/calculations.js'

test('加速度计算会转换为固件子步单位并计算加速过程', () => {
  const { errors, result } = calculateAcceleration({ node: 1, acceleration: 100, targetSpeed: 30 })

  assert.deepEqual(errors, {})
  assert.equal(result.accelerationSubsteps, 5120000)
  assert.equal(result.targetSpeedSubsteps, 1536000)
  assert.equal(result.rampTime, 0.3)
  assert.equal(result.distance, 4.5)
  assert.equal(result.command, '#SETLIMIT 1 ACC 100')
})

test('PIDV 参数会生成固件命令并提供范围占比', () => {
  const { errors, result } = calculatePidv({ node: 2, kp: 200, ki: 300, kd: 250, kv: 80 })

  assert.deepEqual(errors, {})
  assert.equal(result.kpPercent, 4)
  assert.equal(result.kiPercent, 6)
  assert.equal(result.command, '#SETPID 2 KP 200 KI 300 KD 250 KV 80')
})

test('越界或非整数输入会返回中文错误', () => {
  const accelerationErrors = validateAccelerationForm({ node: 8, acceleration: 0, targetSpeed: 31 })
  const pidvErrors = validatePidvForm({ node: 0, kp: 1.5, ki: 5001, kd: '', kv: 0 })

  assert.match(accelerationErrors.node, /节点编号/)
  assert.match(accelerationErrors.acceleration, /加速度范围/)
  assert.match(accelerationErrors.targetSpeed, /目标速度范围/)
  assert.match(pidvErrors.node, /节点编号/)
  assert.match(pidvErrors.kp, /整数/)
  assert.match(pidvErrors.ki, /0～5000/)
  assert.match(pidvErrors.kd, /请输入/)
})
