export const DEVICE_PARAMETER_FIELDS = Object.freeze({
  acceleration: ['acceleration', 'acc', 'ACC'],
  speed: ['speed', 'SPEED'],
  currentLimit: ['currentLimit', 'current', 'CURRENT'],
  kp: ['kp', 'KP'],
  ki: ['ki', 'KI'],
  kd: ['kd', 'KD'],
  kv: ['kv', 'KV'],
})

function normalizeJointKey(key) {
  const text = String(key || '').trim().toUpperCase()
  if (/^J[1-7]$/.test(text)) return text
  if (/^[1-7]$/.test(text)) return `J${text}`
  return ''
}

export function unwrapDeviceParameter(value) {
  if (value && typeof value === 'object') {
    return value.applied ?? value.value ?? value.configured ?? value.raw
  }
  return value
}

export function getSnapshotJointMap(snapshot) {
  const source = snapshot?.joints || snapshot?.parameters?.joints || {}
  if (Array.isArray(source)) {
    return source.reduce((result, item) => {
      const key = normalizeJointKey(item?.joint || item?.node || item?.id)
      if (key) result[key] = item
      return result
    }, {})
  }

  return Object.entries(source).reduce((result, [key, value]) => {
    const joint = normalizeJointKey(key)
    if (joint) result[joint] = value
    return result
  }, {})
}

export function buildDeviceParameterMemory(snapshot) {
  const joints = getSnapshotJointMap(snapshot)
  return {
    sampledAt: snapshot?.sampledAt || snapshot?.sampled_at || snapshot?.readAt || new Date().toISOString(),
    source: snapshot?.source || 'device',
    sessionId: snapshot?.sessionId || snapshot?.session_id || '',
    joints: Object.fromEntries(Object.entries(joints).map(([joint, parameters]) => [joint, { ...parameters }])),
  }
}

export function getMemoryJointParameters(memory, joint) {
  const key = normalizeJointKey(joint)
  return key ? memory?.joints?.[key] || null : null
}

export function extractDeviceParameterValues(parameters) {
  const result = {}
  const source = parameters && typeof parameters === 'object' ? parameters : {}

  for (const [field, names] of Object.entries(DEVICE_PARAMETER_FIELDS)) {
    const key = names.find((name) => source[name] !== undefined)
    if (!key) continue
    const value = Number(unwrapDeviceParameter(source[key]))
    if (Number.isFinite(value)) result[field] = value
  }

  return result
}
