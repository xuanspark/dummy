import test from 'node:test'
import assert from 'node:assert/strict'

import {
  getHardwarePresetForJoint,
  getHardwareCombinationProfile,
  getJointProfile,
  HARDWARE_PRESETS,
  HARDWARE_PROFILES,
  MOTOR_OPTIONS,
  REDUCER_OPTIONS,
} from '../src/utils/hardwareProfiles.js'
import {
  ACCELERATION_MAX,
  ACCELERATION_MIN,
  PID_MAX,
  SPEED_MAX,
} from '../src/utils/calculations.js'
import {
  buildTuningRecommendation,
  validateTuningForm,
} from '../src/utils/tuningAdvisor.js'

const baseParams = {
  reducerRatio: 50,
  acceleration: 100,
  speed: 20,
  currentLimit: 2,
  kp: 200,
  ki: 300,
  kd: 250,
  kv: 80,
}

function createRecommendation(symptom, options = {}) {
  const joint = options.joint || 'J1'
  const profile = getJointProfile(joint)

  return buildTuningRecommendation({
    joint,
    profile,
    symptom,
    severity: options.severity || 'moderate',
    motionState: options.motionState || 'moving',
    params: { ...baseParams, ...options.params },
  })
}

test('硬件配置应按关节返回正确的电机和减速机', () => {
  const expected = {
    J1: ['42 电机（40mm 长）', 'mini11-50', 50, 2],
    J2: ['42 电机（40mm 长）', 'mini11-50', 50, 2],
    J3: ['42 电机（40mm 长）', 'mini11-50', 50, 2],
    J4: ['35 电机（28mm 型）', 'mini11-50', 50, 1.2],
    J5: ['35 电机（28mm 型）', 'mini8-50', 50, 1.2],
    J6: ['35 电机（28mm 型）', 'mini8-50', 50, 1.2],
    J7: ['35 电机（28mm 型）', '无减速机', 1, 1.2],
  }

  for (const [joint, [motor, reducer, ratio, currentLimitMax]] of Object.entries(expected)) {
    const profile = getJointProfile(joint)
    assert.equal(profile.motor, motor)
    assert.equal(profile.reducer, reducer)
    assert.equal(profile.ratio, ratio)
    assert.equal(profile.currentLimitMax, currentLimitMax)
    assert.equal(profile.joint, joint)
  }

  assert.equal(getJointProfile('unknown').joint, 'J1')
  assert.deepEqual(Object.keys(HARDWARE_PROFILES), ['J1', 'J2', 'J3', 'J4', 'J5', 'J6', 'J7'])
})

test('硬件下拉预设应覆盖四种有效组合并限制减速比', () => {
  assert.deepEqual(HARDWARE_PRESETS.map((preset) => preset.id), [
    '42-mini11-50',
    '35-mini11-50',
    '35-mini8-50',
    '35-direct',
  ])
  assert.equal(getHardwarePresetForJoint('J6').id, '35-mini8-50')

  const errors = validateTuningForm({
    reducerRatio: 25,
    acceleration: 100,
    speed: 30,
    currentLimit: 2,
    kp: 200,
    ki: 300,
    kd: 250,
    kv: 80,
  }, getJointProfile('J1'))

  assert.match(errors.reducerRatio, /1:1|50:1/)
})

test('调参表单应接受合法边界并拒绝越界或非整数 PIDV', () => {
  const profile = getJointProfile('J4')
  const validForm = {
    reducerRatio: profile.ratio,
    acceleration: ACCELERATION_MIN,
    speed: 0,
    currentLimit: 0.001,
    kp: 0,
    ki: PID_MAX,
    kd: 0,
    kv: PID_MAX,
  }

  assert.deepEqual(validateTuningForm(validForm, profile), {})

  const errors = validateTuningForm({
    ...validForm,
    reducerRatio: 0,
    acceleration: ACCELERATION_MAX + 1,
    speed: SPEED_MAX + 1,
    currentLimit: profile.currentLimitMax + 0.01,
    kp: 1.5,
    ki: PID_MAX + 1,
    kd: -1,
    kv: 'invalid',
  }, profile)

  assert.deepEqual(Object.keys(errors).sort(), [
    'acceleration',
    'currentLimit',
    'kd',
    'ki',
    'kp',
    'kv',
    'reducerRatio',
    'speed',
  ])
})

test('七类现象应生成对应的保守调参字段', () => {
  const expectedFields = {
    jitter: ['kp', 'kv'],
    stutter: ['kp', 'kv'],
    overshoot: ['kp', 'kd'],
    slow: ['kp', 'kv'],
    torque: [],
    noise: ['kv', 'kd'],
    heat: ['ki', 'kp'],
  }

  for (const [symptom, fields] of Object.entries(expectedFields)) {
    const result = createRecommendation(symptom)
    assert.equal(result.symptom, symptom)
    assert.deepEqual(result.changes.map((change) => change.field), fields)
    assert.equal(result.changes.length, fields.length)
    assert.equal(result.changes.some((change) => ['acceleration', 'speed'].includes(change.field)), false)
    assert.equal(result.commands.limitParts.length, 3)
    assert.match(result.warning, /建议|必须/)
  }
})

test('建议结果应同时保留调整前后值并可应用到当前参数', () => {
  const params = { ...baseParams, kp: 400, kv: 120 }
  const result = createRecommendation('jitter', { params })
  const kpChange = result.changes.find((change) => change.field === 'kp')
  const kvChange = result.changes.find((change) => change.field === 'kv')

  assert.equal(kpChange.before, 400)
  assert.equal(kpChange.after, 380)
  assert.equal(kpChange.delta, -20)
  assert.equal(kvChange.before, 120)
  assert.equal(kvChange.after, 114)
  assert.equal(kvChange.delta, -6)

  const applied = { ...params, ...result.next }
  assert.equal(applied.kp, 380)
  assert.equal(applied.kv, 114)
  assert.equal(applied.ki, params.ki)
  assert.equal(applied.kd, params.kd)
})

test('严重程度应按轻微、明显、严重逐步放大调整幅度', () => {
  const mild = createRecommendation('jitter', { severity: 'mild' })
  const moderate = createRecommendation('jitter', { severity: 'moderate' })
  const severe = createRecommendation('jitter', { severity: 'severe' })

  const getKp = (result) => result.next.kp
  assert.equal(getKp(mild), 195)
  assert.equal(getKp(moderate), 190)
  assert.equal(getKp(severe), 187)
  assert.ok(getKp(severe) < getKp(moderate))
  assert.ok(getKp(moderate) < getKp(mild))
})

test('发热建议优先调整 PIDV，不自动降低 CURRENT 限制', () => {
  const result = createRecommendation('heat', {
    joint: 'J4',
    params: { currentLimit: 1.2 },
  })
  const currentChange = result.changes.find((change) => change.field === 'currentLimit')

  assert.equal(currentChange, undefined)
  assert.equal(result.next.currentLimit, 1.2)
  assert.deepEqual(result.changes.map((change) => change.field), ['ki', 'kp'])
  assert.equal(result.commands.limitParts[2], '#SETLIMIT 4 CURRENT 1.2')
})

test('建议结果应生成 J1～J7 对应的加速度、电流和 PIDV 命令', () => {
  const result = createRecommendation('stutter', {
    joint: 'J5',
    params: {
      acceleration: 12.34567,
      speed: 3.45678,
      currentLimit: 1.11111,
      kp: 321,
      ki: 654,
      kd: 987,
      kv: 123,
    },
  })

  assert.deepEqual(result.commands.limitParts, [
    '#SETLIMIT 5 ACC 12.3457',
    '#SETLIMIT 5 SPEED 3.4568',
    '#SETLIMIT 5 CURRENT 1.111',
  ])
  assert.equal(result.commands.pid, '#SETPID 5 KP 331 KI 654 KD 987 KV 127')
})

test('手动选择不同硬件组合后 PIDV 建议保持保守幅度一致', () => {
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
  const params = { ...baseParams, kp: 400, kv: 120 }
  const base = buildTuningRecommendation({
    joint: 'J1',
    profile: baseProfile,
    symptom: 'jitter',
    severity: 'moderate',
    motionState: 'moving',
    params,
  })
  const direct = buildTuningRecommendation({
    joint: 'J1',
    profile: directProfile,
    symptom: 'jitter',
    severity: 'moderate',
    motionState: 'moving',
    params,
  })

  assert.equal(direct.next.kp, base.next.kp)
  assert.equal(direct.next.kv, base.next.kv)
  assert.equal(direct.profile.currentLimitMax, 1.2)
})
