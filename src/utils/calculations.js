import { getHardwareCharacteristics } from './hardwareProfiles.js'

export const STEPS_PER_REVOLUTION = 51200
export const PID_MAX = 5000
export const ACCELERATION_MIN = 1 / STEPS_PER_REVOLUTION
export const ACCELERATION_MAX = 1000
export const SPEED_MAX = 30

export const DEFAULT_ACCELERATION_FORM = Object.freeze({
  node: 1,
  acceleration: 100,
  targetSpeed: 30,
})

export const DEFAULT_PIDV_FORM = Object.freeze({
  node: 1,
  kp: 200,
  ki: 300,
  kd: 250,
  kv: 80,
})

function toFiniteNumber(value) {
  if (value === '' || value === null || value === undefined) return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

function validateNode(node) {
  const value = toFiniteNumber(node)
  if (value === null || !Number.isInteger(value) || value < 1 || value > 7) {
    return '节点编号必须是 1～7 的整数'
  }
  return ''
}

export function validateAccelerationForm(form) {
  const errors = {}
  const acceleration = toFiniteNumber(form.acceleration)
  const targetSpeed = toFiniteNumber(form.targetSpeed)

  const nodeError = validateNode(form.node)
  if (nodeError) errors.node = nodeError

  if (acceleration === null) {
    errors.acceleration = '请输入加速度'
  } else if (acceleration < ACCELERATION_MIN || acceleration > ACCELERATION_MAX) {
    errors.acceleration = `加速度范围为 ${ACCELERATION_MIN.toFixed(8)}～${ACCELERATION_MAX} 转/秒²`
  }

  if (targetSpeed === null) {
    errors.targetSpeed = '请输入目标速度'
  } else if (targetSpeed < 0 || targetSpeed > SPEED_MAX) {
    errors.targetSpeed = `目标速度范围为 0～${SPEED_MAX} 转/秒`
  }

  return errors
}

export function calculateAcceleration(form) {
  const errors = validateAccelerationForm(form)
  if (Object.keys(errors).length > 0) return { errors, result: null }

  const acceleration = Number(form.acceleration)
  const targetSpeed = Number(form.targetSpeed)
  const hardware = getHardwareCharacteristics(form.profile || form.hardware)
  const ratio = hardware.ratio || 1
  const jointAcceleration = acceleration / ratio
  const jointTargetSpeed = targetSpeed / ratio
  const rampTime = targetSpeed === 0 ? 0 : targetSpeed / acceleration
  const distance = 0.5 * acceleration * rampTime ** 2
  const jointDistance = distance / ratio

  return {
    errors: {},
    result: {
      node: Number(form.node),
      accelerationRps2: acceleration,
      accelerationSubsteps: acceleration * STEPS_PER_REVOLUTION,
      targetSpeedRps: targetSpeed,
      targetSpeedSubsteps: targetSpeed * STEPS_PER_REVOLUTION,
      rampTime,
      distance,
      reductionRatio: ratio,
      jointAccelerationRps2: jointAcceleration,
      jointAccelerationDegPerSecondSquared: jointAcceleration * 360,
      jointTargetSpeedRps: jointTargetSpeed,
      jointTargetSpeedDegPerSecond: jointTargetSpeed * 360,
      jointDistance,
      jointDistanceDegrees: jointDistance * 360,
      // 保留旧字段，避免外部调用方升级时中断。新页面使用明确的 joint* 字段。
      hardwareAccelerationRps2: jointAcceleration,
      hardwareAccelerationSubsteps: jointAcceleration * STEPS_PER_REVOLUTION,
      hardwareTargetSpeedRps: jointTargetSpeed,
      hardwareTargetSpeedSubsteps: jointTargetSpeed * STEPS_PER_REVOLUTION,
      hardwareRampTime: rampTime,
      hardwareDistance: jointDistance,
      hardware,
      command: `#SETLIMIT ${Number(form.node)} ACC ${acceleration}`,
    },
  }
}

export function validatePidvForm(form) {
  const errors = {}
  const nodeError = validateNode(form.node)
  if (nodeError) errors.node = nodeError

  for (const field of ['kp', 'ki', 'kd', 'kv']) {
    const value = toFiniteNumber(form[field])
    if (value === null) {
      errors[field] = `请输入 ${field.toUpperCase()}`
    } else if (!Number.isInteger(value) || value < 0 || value > PID_MAX) {
      errors[field] = `${field.toUpperCase()} 必须是 0～${PID_MAX} 的整数`
    }
  }

  return errors
}

export function calculatePidv(form) {
  const errors = validatePidvForm(form)
  if (Object.keys(errors).length > 0) return { errors, result: null }

  const values = ['kp', 'ki', 'kd', 'kv'].reduce((result, field) => {
    result[field] = Number(form[field])
    result[`${field}Percent`] = (result[field] / PID_MAX) * 100
    return result
  }, {})
  const hardware = getHardwareCharacteristics(form.profile || form.hardware)

  return {
    errors: {},
    result: {
      node: Number(form.node),
      ...values,
      hardware,
      pidSafetyNote: 'PIDV 安全值不能仅凭电机和减速机型号计算，必须逐轴低速实测。',
      fixedPointFormula: {
        positionError: 'eP=clamp(goal-actual, -3200, 3200)',
        velocityError: 'eV=clamp((goalVelocity-actualVelocity)>>7, -4000, 4000)',
        integral: '积分累计 += KI×eP + KV×eV，I=积分累计>>7',
        output: '输出=(KP×eP + I + KD×eV)>>10，再限制在±CURRENT',
      },
      command: `#SETPID ${Number(form.node)} KP ${values.kp} KI ${values.ki} KD ${values.kd} KV ${values.kv}`,
    },
  }
}

export function formatNumber(value, digits = 6) {
  if (!Number.isFinite(value)) return '--'
  return Number(value.toFixed(digits)).toString()
}
