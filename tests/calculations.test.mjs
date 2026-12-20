import test from 'node:test'
import assert from 'node:assert/strict'
import {
  calculateAcceleration,
  calculatePidv,
  validateAccelerationForm,
  validatePidvForm,
} from '../src/utils/calculations.js'
import {
  getHardwareCombinationProfile,
  getJointProfile,
  MOTOR_OPTIONS,
  REDUCER_OPTIONS,
} from '../src/utils/hardwareProfiles.js'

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

test('加速度计算会随电机、减速器和减速比换算机械端结果', () => {
  const j1Profile = getHardwareCombinationProfile(
    getJointProfile('J1'),
    MOTOR_OPTIONS[0],
    REDUCER_OPTIONS[0],
    50,
  )
  const j7Profile = getHardwareCombinationProfile(
    getJointProfile('J7'),
    MOTOR_OPTIONS[1],
    REDUCER_OPTIONS[2],
    1,
  )
  const j1 = calculateAcceleration({ node: 1, acceleration: 100, targetSpeed: 30, profile: j1Profile })
  const j7 = calculateAcceleration({ node: 7, acceleration: 100, targetSpeed: 30, profile: j7Profile })

  assert.deepEqual(j1.errors, {})
  assert.deepEqual(j7.errors, {})
  assert.notEqual(j1.result.hardwareAccelerationSubsteps, j7.result.hardwareAccelerationSubsteps)
  assert.notEqual(j1.result.hardwareTargetSpeedSubsteps, j7.result.hardwareTargetSpeedSubsteps)
  assert.equal(j1.result.hardwareTargetSpeedRps, 0.6)
  assert.equal(j7.result.hardwareTargetSpeedRps, 30)
})

test('PIDV 参考值会随硬件组合变化但固件命令保留原始参数', () => {
  const baseProfile = getHardwareCombinationProfile(
    getJointProfile('J1'),
    MOTOR_OPTIONS[0],
    REDUCER_OPTIONS[0],
    50,
  )
  const directProfile = getHardwareCombinationProfile(
    getJointProfile('J1'),
    MOTOR_OPTIONS[1],
    REDUCER_OPTIONS[2],
    1,
  )
  const base = calculatePidv({ node: 1, kp: 200, ki: 300, kd: 250, kv: 80, profile: baseProfile })
  const direct = calculatePidv({ node: 1, kp: 200, ki: 300, kd: 250, kv: 80, profile: directProfile })

  assert.notEqual(base.result.hardwareKP, direct.result.hardwareKP)
  assert.equal(base.result.command, '#SETPID 1 KP 200 KI 300 KD 250 KV 80')
  assert.equal(direct.result.command, base.result.command)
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
