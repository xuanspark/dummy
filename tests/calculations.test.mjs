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

test('ACC 按减速比换算为关节角速度和角加速度', () => {
  const profile = getHardwareCombinationProfile(
    getJointProfile('J1'),
    MOTOR_OPTIONS[0],
    REDUCER_OPTIONS[0],
    50,
  )
  const { result } = calculateAcceleration({ node: 1, acceleration: 10, targetSpeed: 30, profile })

  assert.equal(result.accelerationSubsteps, 512000)
  assert.equal(result.jointAccelerationRps2, 0.2)
  assert.equal(result.jointAccelerationDegPerSecondSquared, 72)
  assert.equal(result.jointTargetSpeedRps, 0.6)
  assert.equal(result.jointTargetSpeedDegPerSecond, 216)
  assert.equal(result.jointDistance, 0.9)
  assert.equal(result.jointDistanceDegrees, 324)
})

test('J7 机械直连按 1:1 计算，并保留固件映射提示', () => {
  const profile = getJointProfile('J7')
  const result = calculateAcceleration({ node: 7, acceleration: 10, targetSpeed: 30, profile }).result

  assert.equal(result.reductionRatio, 1)
  assert.equal(result.jointAccelerationDegPerSecondSquared, 3600)
  assert.equal(result.jointTargetSpeedDegPerSecond, 10800)
  assert.match(profile.mappingWarning, /StepHand/)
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

test('J1、J6、J7 使用减速比换算关节物理单位', () => {
  const j1 = calculateAcceleration({
    node: 1,
    acceleration: 10,
    targetSpeed: 20,
    profile: getJointProfile('J1'),
  })
  const j6 = calculateAcceleration({
    node: 6,
    acceleration: 10,
    targetSpeed: 20,
    profile: getJointProfile('J6'),
  })
  const j7 = calculateAcceleration({
    node: 7,
    acceleration: 10,
    targetSpeed: 20,
    profile: getJointProfile('J7'),
  })

  assert.equal(j1.result.jointAccelerationDegPerSecondSquared, 72)
  assert.equal(j6.result.jointAccelerationDegPerSecondSquared, 72)
  assert.equal(j7.result.jointAccelerationDegPerSecondSquared, 3600)
  assert.equal(j1.result.jointTargetSpeedDegPerSecond, 144)
  assert.equal(j7.result.jointTargetSpeedDegPerSecond, 7200)
  assert.match(getJointProfile('J7').mappingWarning, /REF StepHand/)
})

test('PIDV 不伪造硬件安全换算并保留固定点诊断', () => {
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

  assert.equal(base.result.hardwareKP, undefined)
  assert.equal(direct.result.hardwareKP, undefined)
  assert.match(base.result.pidSafetyNote, /不能仅凭电机和减速机型号计算/)
  assert.match(base.result.fixedPointFormula.output, /KP/)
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
