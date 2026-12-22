import { ACCELERATION_MIN, ACCELERATION_MAX, PID_MAX, SPEED_MAX } from './calculations.js'
import { REDUCER_RATIO_OPTIONS } from './hardwareProfiles.js'

export const SYMPTOM_OPTIONS = Object.freeze([
  { value: 'jitter', label: '抖动或震荡' },
  { value: 'stutter', label: '卡顿或爬行' },
  { value: 'overshoot', label: '过冲或回弹' },
  { value: 'slow', label: '响应慢' },
  { value: 'torque', label: '力矩不足或疑似失步' },
  { value: 'noise', label: '噪声或高频啸叫' },
  { value: 'heat', label: '电机发热' },
])

export const SEVERITY_OPTIONS = Object.freeze([
  { value: 'mild', label: '轻微' },
  { value: 'moderate', label: '明显' },
  { value: 'severe', label: '严重' },
])

export const MOTION_STATE_OPTIONS = Object.freeze([
  { value: 'stationary', label: '静止保持' },
  { value: 'starting', label: '启动加速' },
  { value: 'moving', label: '匀速运动' },
  { value: 'stopping', label: '减速停止' },
])

export const CONTROL_PARAMETER_FIELDS = Object.freeze(['kp', 'ki', 'kd', 'kv'])

const severityScale = { mild: 0.5, moderate: 1, severe: 1.35 }

const symptomRules = {
  jitter: {
    title: '先降低 PIDV 闭环激进程度',
    reason: '抖动通常与位置环或速度环增益偏高有关。ACC 只是运动限制，先调整 KP，再观察 KV，避免同时大幅改动积分项。',
    changes: [
      ['kp', '减小', 0.05],
      ['kv', '减小', 0.05],
    ],
    steps: ['保持当前运动轨迹不变，先只应用 KP 调整。', '仍然抖动时再应用 KV 调整。', 'ACC 和 SPEED 保持不变，只有确认启动冲击来自运动限制时才单独检查。'],
  },
  stutter: {
    title: '先调整 PIDV 闭环控制',
    reason: '卡顿或爬行优先检查 PIDV 控制回路。ACC 和 SPEED 只是运动限制，不作为本次自动控制参数建议。',
    changes: [
      ['kp', '增大', 0.03],
      ['kv', '增大', 0.03],
    ],
    steps: ['先小幅增加 KP，重复同一段运动。', '跟随误差仍大时再小幅增加 KV。', '检查机械阻力、编码器零点和电流反馈，ACC 和 SPEED 保持不变。'],
  },
  overshoot: {
    title: '增加阻尼并降低位置环目标',
    reason: '过冲或回弹通常需要降低位置环增益，并适度增加微分阻尼。',
    changes: [
      ['kp', '减小', 0.08],
      ['kd', '增大', 0.05],
    ],
    steps: ['先只降低 KP，确认过冲幅度变化。', '仍有回弹时再增加 KD。', '注意 KD 增大可能放大编码器噪声。'],
  },
  slow: {
    title: '小幅提高响应速度',
    reason: '响应慢时应小步增加位置环和速度环增益，避免一次性大改导致抖动。',
    changes: [
      ['kp', '增大', 0.05],
      ['kv', '增大', 0.05],
    ],
    steps: ['先增加 KP 并测试定位误差。', '误差仍大时再增加 KV。', '出现抖动后退回上一个稳定值。'],
  },
  torque: {
    title: '先停止并检查力矩链路',
    reason: '疑似失步或力矩不足时，不能仅靠 PIDV 冒险增加输出。先检查机械阻力、供电、编码器和 CURRENT 是否限幅，本次不自动修改 ACC、SPEED 或 PIDV。',
    changes: [],
    steps: ['停止连续运行，确认机械运动区域安全。', '检查机械阻力、供电、编码器和 CURRENT 限幅。', '完成检查后再逐轴低速决定是否小幅调整 KP 或 KI。'],
  },
  noise: {
    title: '降低高频增益变化',
    reason: '高频啸叫或噪声可能来自速度环、微分项或编码器反馈噪声。先小幅降低 KV 和 KD。',
    changes: [
      ['kv', '减小', 0.05],
      ['kd', '减小', 0.05],
    ],
    steps: ['先降低 KV，确认噪声是否变化。', '仍有啸叫时再降低 KD。', '检查编码器线缆、接地和机械共振。'],
  },
  heat: {
    title: '先降低 PIDV 持续输出',
    reason: '发热时应先停止长时间测试。ACC 和 SPEED 只是运动限制，优先小幅降低 KI 和 KP，避免积分或位置误差持续产生输出。',
    changes: [
      ['ki', '减小', 0.08],
      ['kp', '减小', 0.03],
    ],
    steps: ['停止运行并等待电机降温，先降低 KI。', '温度仍升高时再降低 KP。', '检查机械卡滞、持续位置误差和电流反馈，ACC 和 SPEED 保持不变。'],
  },
}

const parameterMeta = {
  acceleration: { label: 'ACC', unit: '转/秒²', digits: 4 },
  speed: { label: 'SPEED', unit: '转/秒', digits: 4 },
  currentLimit: { label: 'CURRENT', unit: 'A', digits: 3 },
  kp: { label: 'KP', unit: '', digits: 0 },
  ki: { label: 'KI', unit: '', digits: 0 },
  kd: { label: 'KD', unit: '', digits: 0 },
  kv: { label: 'KV', unit: '', digits: 0 },
}

export function validateTuningForm(form, profile) {
  const errors = {}
  const checks = [
    ['acceleration', ACCELERATION_MIN, ACCELERATION_MAX, 'ACC 必须在允许范围内'],
    ['speed', 0, SPEED_MAX, 'SPEED 必须在 0～30 转/秒范围内'],
    ['currentLimit', 0.001, profile.currentLimitMax, `CURRENT 必须在 0.001～${profile.currentLimitMax} A 范围内`],
    ['kp', 0, PID_MAX, 'KP 必须在 0～5000 范围内'],
    ['ki', 0, PID_MAX, 'KI 必须在 0～5000 范围内'],
    ['kd', 0, PID_MAX, 'KD 必须在 0～5000 范围内'],
    ['kv', 0, PID_MAX, 'KV 必须在 0～5000 范围内'],
  ]

  for (const [field, min, max, message] of checks) {
    const value = Number(form[field])
    const requiresInteger = ['kp', 'ki', 'kd', 'kv'].includes(field)
    if (!Number.isFinite(value) || value < min || value > max || (requiresInteger && !Number.isInteger(value))) {
      errors[field] = message
    }
  }

  const ratio = Number(form.reducerRatio)
  if (!REDUCER_RATIO_OPTIONS.includes(ratio)) errors.reducerRatio = '减速比必须从 1:1 或 50:1 中选择'
  return errors
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

function roundValue(value, digits) {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function formatValue(value, field) {
  return roundValue(value, parameterMeta[field].digits)
}

function getHardwareAdjustmentFactor(profile, field) {
  const factors = profile?.tuningFactors || {}
  if (field === 'acceleration') return Number(factors.accelerationFactor) || 1
  if (field === 'speed') return Number(factors.speedFactor) || 1
  // PIDV 的安全值不能由电机或减速机型号直接换算。这里保留症状规则的
  // 保守调整幅度，不再用硬件系数伪造 PIDV 变化量。
  if (['kp', 'ki', 'kd', 'kv'].includes(field)) return 1
  return 1
}

function getEffectiveAdjustment(basePercent, direction, profile, field) {
  const hardwareFactor = getHardwareAdjustmentFactor(profile, field)
  if (direction === '减小') return basePercent / hardwareFactor
  return basePercent * hardwareFactor
}

function buildCommand(jointNumber, params) {
  const limitParts = [
    `#SETLIMIT ${jointNumber} ACC ${formatValue(params.acceleration, 'acceleration')}`,
    `#SETLIMIT ${jointNumber} SPEED ${formatValue(params.speed, 'speed')}`,
    `#SETLIMIT ${jointNumber} CURRENT ${formatValue(params.currentLimit, 'currentLimit')}`,
  ]
  const pid = `#SETPID ${jointNumber} KP ${params.kp} KI ${params.ki} KD ${params.kd} KV ${params.kv}`
  return { limitParts, pid }
}

function buildChanges(params, next) {
  return Object.keys(parameterMeta)
    .filter((field) => Number(params[field]) !== Number(next[field]))
    .map((field) => {
      const before = formatValue(Number(params[field]), field)
      const after = formatValue(Number(next[field]), field)
      const delta = formatValue(after - before, field)

      return {
        field,
        label: parameterMeta[field].label,
        unit: parameterMeta[field].unit,
        direction: delta > 0 ? '增大' : '减小',
        before,
        after,
        delta,
      }
    })
}

export function buildTuningRecommendationFromNext({
  joint,
  profile,
  symptom,
  severity,
  motionState,
  params,
  next,
  metadata = {},
}) {
  const base = buildTuningRecommendation({
    joint,
    profile,
    symptom,
    severity,
    motionState,
    params,
  })
  const mergedNext = { ...params, ...next }
  const jointNumber = Number(joint.replace('J', ''))

  return {
    ...base,
    ...metadata,
    changes: buildChanges(params, mergedNext),
    next: mergedNext,
    commands: buildCommand(jointNumber, mergedNext),
  }
}

export function buildTuningRecommendation({ joint, profile, symptom, severity, motionState, params }) {
  const rule = symptomRules[symptom] || symptomRules.jitter
  const scale = severityScale[severity] || 1
  const next = { ...params }
  const changes = []

  for (const [field, direction, basePercent] of rule.changes) {
    const amount = getEffectiveAdjustment(basePercent * scale, direction, profile, field)
    const current = Number(params[field])
    const factor = direction === '增大' ? 1 + amount : 1 - amount
    let nextValue = current * factor

    if (field === 'acceleration') nextValue = clamp(nextValue, ACCELERATION_MIN, ACCELERATION_MAX)
    if (field === 'speed') nextValue = clamp(nextValue, 0, SPEED_MAX)
    if (field === 'currentLimit') nextValue = clamp(nextValue, 0.001, profile.currentLimitMax)
    if (['kp', 'ki', 'kd', 'kv'].includes(field)) nextValue = clamp(Math.round(nextValue), 0, PID_MAX)
    nextValue = formatValue(nextValue, field)
    next[field] = nextValue

    changes.push({
      field,
      label: parameterMeta[field].label,
      unit: parameterMeta[field].unit,
      direction,
      before: formatValue(current, field),
      after: nextValue,
      delta: formatValue(nextValue - current, field),
    })
  }

  const jointNumber = Number(joint.replace('J', ''))
  const commands = buildCommand(jointNumber, next)
  const warning = ['torque', 'heat'].includes(symptom)
    ? '这是保守的离线建议。涉及失步、堵转或发热时，必须先停止连续运行并检查硬件。'
    : '建议一次只应用一组变更，完成同一段实测后再决定是否继续调整。'

  return {
    joint,
    profile,
    symptom,
    severity,
    motionState,
    title: rule.title,
    reason: rule.reason,
    warning,
    limitAdvice: 'ACC、SPEED 和 CURRENT 是运动或安全限制参数，本次自动建议优先调整 PIDV，不自动修改 ACC 和 SPEED。',
    changes,
    next,
    steps: rule.steps,
    commands,
    summary: `${profile.motor}，${profile.reducer}。针对“${SYMPTOM_OPTIONS.find((item) => item.value === symptom)?.label || '当前现象'}”生成保守调整方案。`,
  }
}

export function getParameterMeta(field) {
  return parameterMeta[field]
}
