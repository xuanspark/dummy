export const JOINT_OPTIONS = ['J1', 'J2', 'J3', 'J4', 'J5', 'J6', 'J7']

export const MOTOR_OPTIONS = Object.freeze([
  '42 电机（40mm 长）',
  '35 电机（28mm 型）',
])

export const REDUCER_OPTIONS = Object.freeze([
  'mini11-50',
  'mini8-50',
  '无减速机',
])

export const REDUCER_RATIO_OPTIONS = Object.freeze([1, 50])

export const HARDWARE_PRESETS = Object.freeze([
  Object.freeze({
    id: '42-mini11-50',
    joints: Object.freeze(['J1', 'J2', 'J3']),
    motor: MOTOR_OPTIONS[0],
    reducer: REDUCER_OPTIONS[0],
    ratio: 50,
  }),
  Object.freeze({
    id: '35-mini11-50',
    joints: Object.freeze(['J4']),
    motor: MOTOR_OPTIONS[1],
    reducer: REDUCER_OPTIONS[0],
    ratio: 50,
  }),
  Object.freeze({
    id: '35-mini8-50',
    joints: Object.freeze(['J5', 'J6']),
    motor: MOTOR_OPTIONS[1],
    reducer: REDUCER_OPTIONS[1],
    ratio: 50,
  }),
  Object.freeze({
    id: '35-direct',
    joints: Object.freeze(['J7']),
    motor: MOTOR_OPTIONS[1],
    reducer: REDUCER_OPTIONS[2],
    ratio: 1,
  }),
])

const common42Defaults = {
  acceleration: 100,
  speed: 30,
  currentLimit: 2,
  kp: 200,
  ki: 300,
  kd: 250,
  kv: 80,
}

const common35Defaults = {
  acceleration: 100,
  speed: 30,
  currentLimit: 1.2,
  kp: 195,
  ki: 300,
  kd: 250,
  kv: 80,
}

function createProfile(joint, motor, reducer, ratio, defaults, note) {
  return Object.freeze({
    joint,
    motor,
    reducer,
    ratio,
    currentLimitMax: defaults.currentLimit,
    defaults: Object.freeze({ ...defaults }),
    note,
  })
}

export const HARDWARE_PROFILES = Object.freeze({
  J1: createProfile('J1', '42 电机（40mm 长）', 'mini11-50', 50, common42Defaults, '大电机配 50:1 减速机，优先关注启动加速度和位置环抖动。'),
  J2: createProfile('J2', '42 电机（40mm 长）', 'mini11-50', 50, common42Defaults, '大电机配 50:1 减速机，优先关注启动加速度和位置环抖动。'),
  J3: createProfile('J3', '42 电机（40mm 长）', 'mini11-50', 50, common42Defaults, '大电机配 50:1 减速机，优先关注启动加速度和位置环抖动。'),
  J4: createProfile('J4', '35 电机（28mm 型）', 'mini11-50', 50, common35Defaults, '小电机配 50:1 减速机，卡顿时先降低加速度和速度。'),
  J5: createProfile('J5', '35 电机（28mm 型）', 'mini8-50', 50, common35Defaults, '小电机配 50:1 减速机，卡顿时先降低加速度和速度。'),
  J6: createProfile('J6', '35 电机（28mm 型）', 'mini8-50', 50, common35Defaults, '小电机配 50:1 减速机，卡顿时先降低加速度和速度。'),
  J7: createProfile('J7', '35 电机（28mm 型）', '无减速机', 1, common35Defaults, '直连关节没有减速机，速度和加速度变化更容易直接表现为抖动或噪声。'),
})

export function getJointProfile(joint) {
  return HARDWARE_PROFILES[joint] || HARDWARE_PROFILES.J1
}

export function getHardwarePresetForJoint(joint) {
  return HARDWARE_PRESETS.find((preset) => preset.joints.includes(joint)) || HARDWARE_PRESETS[0]
}
