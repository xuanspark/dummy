// 本文件只参与离线HTML构建，所有请求均在内存与浏览器本地存储中处理。
import { home, jointLimits, newPoint } from '../../../test/cs/source/api.js'
import { movementAllowed } from '../../../test/cs/source/diagnostics.mjs'
import { createPlayback } from './Playback.js'
import { solvePose } from './Cartesian.js'
export { home, jointLimits, newPoint, taskNames } from '../../../test/cs/source/api.js'

const clone = value => JSON.parse(JSON.stringify(value))
const storageKey = 't3-split-layout-programs-v1'
export const restPose = Object.freeze([0, -75, 180, 0, 0, 0])
export const handLimits = Object.freeze([0, 100])
const status = {
  simulation: true, connected: true, enabled: true, homed: false,
  teaching: false, teach_mode: 'OFF', active: false, active_task_id: null, queue: 0,
  state: 'NORMAL', fault: 'none', requires_review: false,
  joints_deg: [...restPose], hand_percent: 0, hand_reference: true,
  joint_speed: 45, executing_speed: null, command_mode: 2, hand_enabled: true,
  hand_online: true, hand_calibrated: true, status_age_ms: 0,
  port: '离线演示', port_open: false, baudrate: 115200,
  nodes: Array.from({ length: 7 }, (_, index) => ({ id: index + 1, online: true, age_ms: 0 })),
}
let programs = [{ id: 'demo', name: '离线示教示例', note: '仅用于页面交互预览', revision: 1,
  points: [newPoint(), { ...newPoint(), joints_deg: [10, 0, 90, 0, 0, 0], note: '第二个演示点' }] }]
try {
  const saved = JSON.parse(globalThis.localStorage?.getItem(storageKey) || 'null')
  if (Array.isArray(saved) && saved.every(item => typeof item.id === 'string' && Array.isArray(item.points))) programs = saved
} catch { /* 浏览器禁用存储或存储损坏时使用本次会话内存。 */ }
const playback = createPlayback(status)
let recording = null
let previewProgramId = null
const tasks = new Map()
const logs = []
let sequence = 1

function save() {
  try { globalThis.localStorage?.setItem(storageKey, JSON.stringify(programs)) }
  catch { /* 本地存储不可用时仍允许当前会话编辑。 */ }
}

function log(text, direction = 'rx') {
  logs.push({ seq: sequence++, direction, text, at: new Date().toISOString() })
  if (logs.length > 300) logs.shift()
}

export function readLogs(after = 0) {
  return clone(logs.filter(row => row.seq > after))
}

function finish(task, state) {
  task.state = state
  status.active = false
  status.active_task_id = null
  status.state = 'NORMAL'
  log(`离线任务：${state === 'succeeded' ? '完成' : '已停止'}，未连接真实设备`)
}

export function readStatus() {
  playback.tick()
  if (status.point_progress?.expires <= performance.now()) status.point_progress = null
  return clone(status)
}

export function readTask(id) { return clone(tasks.get(id) || null) }

function validatePoint(point, maxSpeed = 100) {
  if (!Array.isArray(point.joints_deg) || point.joints_deg.length !== 6 ||
      point.joints_deg.some((value, index) => !Number.isFinite(value) || value < jointLimits[index][0] || value > jointLimits[index][1])) {
    throw new Error('关节目标超出允许范围')
  }
  if (!Number.isFinite(point.speed) || point.speed <= 0 || point.speed > maxSpeed) throw new Error('运动速度超出允许范围')
  if (point.hand_action === 'percent' && (!Number.isFinite(point.hand_percent) ||
    point.hand_percent < handLimits[0] || point.hand_percent > handLimits[1])) throw new Error('手爪开度范围为0～100')
  if (point.dwell_ms !== undefined && (!Number.isFinite(point.dwell_ms) ||
    point.dwell_ms < 0 || point.dwell_ms > 3600000)) throw new Error('停留时间应为 0～3600 秒')
}

export function setPointSpeed(speed) {
  if (status.active || !Number.isFinite(speed) || speed <= 0 || speed > 100) return
  status.joint_speed = speed
}

// 拖动直采当前姿态，不伪造带速度的下发记录。
export function slideJoint(axis, angle) {
  if (!status.simulation || status.state !== 'NORMAL' || !movementAllowed(status)) return
  if (!Number.isInteger(axis) || !jointLimits[axis]) throw new Error('关节编号无效')
  const joints = [...status.joints_deg]
  joints[axis] = angle
  validatePoint({ joints_deg: joints, speed: status.joint_speed }, 100)
  status.joints_deg = joints
  log(`离线滑动：J${axis + 1} → ${angle.toFixed(1)}°`)
}

export function slideHand(value) {
  if (!movementAllowed(status) || !Number.isFinite(value) || value < handLimits[0] || value > handLimits[1]) return
  status.hand_percent = value
  log('离线滑动：J7 → ' + value + '%', 'tx')
}

export function dragAxis(axis, value) {
  if (!status.simulation || !status.connected || !status.teaching || status.active ||
      status.state !== 'NORMAL' || !Number.isFinite(value)) return
  const limits = axis === 6 ? handLimits : jointLimits[axis]
  if (!limits || value < limits[0] || value > limits[1]) return
  if (axis === 6) status.hand_percent = value
  else status.joints_deg[axis] = value
}

function startTask(points, loops = 1, scale = 1, origin = null, label = '程序回放', pointNumber = null, returnLast = true) {
  if (status.active) throw new Error('已有离线动作正在运行')
  if (!status.connected || !status.enabled || status.teaching || status.state !== 'NORMAL' || status.command_mode === 4) throw new Error('当前演示状态不允许运动')
  if (!points.length) throw new Error('请先添加点位')
  points.forEach(point => validatePoint(point))
  if (origin) validatePoint(origin)
  if (!Number.isInteger(loops) || loops < 1 || loops > 999) throw new Error('循环次数应为 1～999 的整数')
  if (!Number.isFinite(scale) || scale < 0.1 || scale > 3) throw new Error('回放倍率应为 0.1～3')
  const targets = clone(points)
  for (const point of targets) point.speed *= scale
  const id = `offline-${Date.now()}-${sequence++}`
  const task = { id, state: 'running', completed_points: 0, current_index: 0, current_loop: 1,
    total_points: points.length * loops, loops, started_ms: Date.now(),
    target: clone(points.at(-1)), error: null, point_number: pointNumber }
  tasks.set(id, task)
  status.active_task_id = id
  if (pointNumber) log('模拟执行第 ' + pointNumber + ' 点，速度 ' + targets[0].speed)
  else log('离线演示任务已开始；仅更新页面示例数据')
  playback.enqueue(targets, () => finish(task, 'succeeded'), task, label, origin, returnLast)
  return { task_id: id, message: '离线演示任务已提交' }
}

function commandPoints(command) {
  const rest = { joints_deg: restPose, speed: 10, homed: false }
  if (command === '!HOME') return [{ joints_deg: home, speed: 10, homed: true }]
  if (['!START', '!RESET', '!CALIBRATION'].includes(command)) return [rest]
  if (command === '!CLOSE') return [rest, { hand_action: 'close' }]
  if (command === '!HD_O') return [{ hand_action: 'open', requiresHome: true }]
  if (command === '!HD_C') return [{ hand_action: 'close', requiresHome: true }]
  if (command === '!HD_ZERO') {
    if (status.enabled) throw new Error('请先失能再标定手爪')
    return ['open', 'close', 'open', 'close'].map(hand_action => ({ hand_action }))
  }
  if (/^!HD_POS\b/.test(command)) {
    const value = Number(command.split(/\s+/).slice(1).join(' ') || NaN)
    if (!Number.isFinite(value) || value < handLimits[0] || value > handLimits[1]) throw new Error('手爪开度范围为0～100')
    return [{ hand_action: 'percent', hand_percent: value, requiresHome: true }]
  }
  if (/^[&>@]/.test(command)) {
    const values = command.slice(1).split(',').map(s => s.trim() ? Number(s) : NaN)
    if (![6, 7].includes(values.length) || !values.every(Number.isFinite)) throw new Error('请输入六个坐标及可选速度')
    const joints = command[0] === '@' ? solvePose(values, status.joints_deg) : values.slice(0, 6)
    const point = { joints_deg: joints, speed: values[6], setSpeed: values.length === 7, requiresHome: true }
    validatePoint({ ...point, speed: point.speed ?? status.joint_speed }, 100)
    return [point]
  }
}

function control(command) {
  const task = tasks.get(status.active_task_id)
  if (command === '!STOP') {
    playback.clear()
    if (task) finish(task, 'stopped')
    status.state = 'EMERGENCY_STOP'
  } else if (command === '!PAUSE' && status.active && status.state === 'NORMAL') {
    playback.pause()
    if (task) task.state = 'paused'
    status.state = 'PAUSED'
  } else if (command === '!RESUME') {
    playback.resume()
    if (task) task.state = 'running'
    status.state = 'NORMAL'
  }
}

export async function request(path, method = 'GET', body) {
  const url = new URL(path, 'http://offline.invalid')
  const parts = url.pathname.split('/').filter(Boolean)
  readStatus()
  if (path === '/health') return { ok: true, runtime: 'offline_preview', version: '离线预览' }
  if (path === '/status') return readStatus()
  if (path === '/device/commands') return { commands: ['#STATUS', '#GETJPOS', '#GETSPEED', '!START', '!HOME', '!STOP', '!RESUME', '!HD_O', '!HD_C', '!HD_POS'].map(name => ({
    name, example: name === '!HD_POS' ? '!HD_POS 50' : name,
    description: '离线交互示例，不发送设备指令', readonly: name.startsWith('#'),
  })) }
  if (path === '/device/ports') return { ports: [{ device: '离线演示', description: '本地交互示例' }] }
  if (path === '/device/connect') {
    status.connected = true
    return { status: readStatus(), message: '已连接离线示例，不访问真实串口' }
  }
  if (path === '/device/disconnect') {
    if (status.teaching) throw new Error('请先结束采点')
    if (status.active) throw new Error('请先结束离线任务')
    status.connected = false
    return { status: readStatus(), message: '已断开离线示例' }
  }
  if (path === '/device/command') {
    const command = String(body?.command || '').trim()
    if (!command) throw new Error('请输入指令')
    log(command, 'tx')
    if (/^#CMDMODE\b/.test(command)) {
      if (status.active || !/^#CMDMODE [1-4]$/.test(command)) throw new Error('请在空闲时选择模式 1～4')
      status.command_mode = Number(command.at(-1))
    }
    if (command === '!HD_EN' || command === '!HD_DIS') {
      if (status.active || !status.enabled || status.state !== 'NORMAL') throw new Error('请先启动机械臂并等待空闲')
      status.hand_enabled = command === '!HD_EN'
    }
    const points = commandPoints(command)
    if (points) {
      if (status.state !== 'NORMAL' || status.active_task_id || !status.connected || status.teaching) {
        throw new Error('当前状态不能执行离线运动')
      }
      if (!status.enabled && !['!START', '!HD_ZERO'].includes(command)) throw new Error('请先启动机械臂')
      if (status.command_mode === 4 && points[0].joints_deg) throw new Error('电机调参模式不能执行关节运动')
      if (!status.hand_enabled && points[0].requiresHome && points[0].hand_action) throw new Error('请先使能手爪')
      if (status.command_mode === 2 && command.startsWith('&') && status.motion_label === '点位运动') {
        playback.replace(points[0], () => log('离线动作完成：' + command))
        return { id: sequence++, command, lines: [], message: '已更新离线运动目标' }
      }
      if (command === '!START') status.enabled = status.hand_enabled = true
      if (command === '!HD_ZERO') status.hand_enabled = true
      playback.enqueue(points, () => {
        if (command === '!CLOSE') status.enabled = status.hand_enabled = false
        if (command === '!HD_ZERO') status.hand_enabled = false
        if (command === '!HD_O') status.hand_reference = true
        log('离线动作完成：' + command)
      }, null, command.split(' ')[0].replace(/^[&>@].*/, '点位运动'))
      return { id: sequence++, command, lines: [], message: '已接收离线动作' }
    }
    control(command)
    const response = command === '#GETJPOS' ? '模拟关节位置：' + status.joints_deg.map(v => v.toFixed(2)).join(' ') + '，开度 ' + status.hand_percent.toFixed(1) + '%'
      : command === '#GETSPEED' ? 'GetSpeed OK SPEED:' + (status.executing_speed ?? status.joint_speed).toFixed(2)
      : command === '#GETCMDMODE' ? 'GetCmdMode OK MODE:' + status.command_mode
      : command === '#STATUS' ? `离线示例状态：${status.state}` : `离线演示：${command} 已处理`
    log(response)
    return { id: sequence++, command, lines: [response], message: '离线交互完成，未发送设备指令' }
  }
  if (path === '/teach/mode' && body.enabled && body.mode === 'EDIT') {
    if (!status.connected || status.active || status.state !== 'NORMAL' || status.fault !== 'none' ||
        status.requires_review || (!status.teaching && !status.enabled)) throw new Error('当前状态不可进入编辑示教')
    if (status.teaching) {
      previewProgramId = recording?.programId ?? null
      recording = null
      status.homed = true
    }
    status.teaching = false
    status.enabled = status.hand_enabled = true
    status.teach_mode = 'EDIT'
    log('!TEACH_EDIT', 'tx')
    log('已进入模拟编辑示教，保持当前姿态')
    return readStatus()
  }
  if (path === '/teach/prepare' || (path === '/teach/mode' && body.enabled)) {
    if (!status.connected || !status.enabled || status.active || status.active_task_id ||
        status.teaching || status.state !== 'NORMAL' || status.requires_review || status.fault !== 'none') {
      throw new Error('请先确认模拟机械臂已使能、空闲且无故障')
    }
    if (home.some((angle, index) => !Number.isFinite(status.joints_deg[index]) ||
        Math.abs(angle - status.joints_deg[index]) > 0.5)) {
      throw new Error('请先在运动控制中执行 HOME，到位后再进入拖动示教')
    }
    if (path === '/teach/prepare') return { ready: true, simulation: true }
    if (body.supported_by_operator !== true) throw new Error('请先确认已扶稳机械臂')
  }
  if (path === '/teach/mode') {
    if (body.enabled && (!status.connected || status.active || status.state !== 'NORMAL')) {
      throw new Error('请在模拟设备已连接且空闲时进入示教')
    }
    if (body.enabled && !status.teaching) {
      previewProgramId = null
      recording = { joints: [...home], hand: status.hand_percent, programId: null }
      status.enabled = status.hand_enabled = false
    } else if (!body.enabled && status.teaching) {
      // 模拟固件退出拖动后同步当前姿态，避免试放前额外插入 HOME。
      status.enabled = status.hand_enabled = true
      status.homed = true
      previewProgramId = recording?.programId ?? null
      recording = null
    }
    status.teaching = Boolean(body.enabled)
    status.teach_mode = body.enabled ? 'DRAG' : 'OFF'
    log(body.enabled ? '!TEACH_DRAG' : '!TEACH_OFF', 'tx')
    log(status.teaching ? '已进入模拟拖动示教' : '已结束模拟拖动示教')
    return { message: status.teaching ? '已进入离线示教' : '已结束离线示教' }
  }
  if (path === '/motion' && method === 'POST') {
    const { point_number, speed_scale, ...point } = body
    return startTask([point], 1, speed_scale, null, '单点执行', point_number)
  }
  if (parts[0] === 'tasks') {
    const task = tasks.get(parts[1])
    if (!task) throw new Error('离线任务不存在')
    if (parts[2] === 'control') {
      if (status.active_task_id !== task.id) throw new Error('离线任务已结束')
      if (body.command === 'pause' && task.state === 'running') control('!PAUSE')
      else if (body.command === 'resume' && task.state === 'paused') control('!RESUME')
      else if (['stop', 'cancel'].includes(body.command)) {
        playback.clear()
        finish(task, body.command === 'stop' ? 'stopped' : 'canceled')
      }
      else throw new Error('当前离线任务状态不支持该操作')
      return { message: '离线任务状态已更新' }
    }
    return clone(task)
  }
  if (parts[0] === 'programs') {
    const program = programs.find(item => item.id === parts[1])
    if (parts.length === 1 && method === 'GET') return clone(programs)
    if (method === 'DELETE' && parts.length === 2) {
      if (status.active || status.active_task_id || status.teaching) throw new Error('请先结束回放或录制')
      if (!program || program.revision !== body?.expected_revision) throw new Error('程序已变化，请重新载入')
      programs = programs.filter(item => item !== program)
      if (previewProgramId === program.id) previewProgramId = null
      save()
      return clone(programs)
    }
    if (method === 'GET') {
      if (!program) throw new Error('示教程序不存在')
      return clone({ recording: null, ...program })
    }
    if (parts[2] === 'trajectory') {
      if (!program || program.revision !== body.expected_revision || !recording || !status.teaching ||
          (recording.programId && recording.programId !== program.id)) throw new Error('本次录制状态已变化')
      if (!body.points.length || body.points.length + program.points.length > 1000) throw new Error('录制点位数量超出范围')
      body.points.forEach(point => validatePoint(point))
      recording.programId = program.id
      const updated = { ...program, recording: {
        first: program.points.length, count: body.points.length,
        origin: { ...newPoint(), joints_deg: [...recording.joints], hand_action: 'percent', hand_percent: recording.hand },
        raw: clone(body.raw), period: body.period,
      }, points: [...program.points, ...clone(body.points)], revision: program.revision + 1 }
      try {
        globalThis.localStorage.setItem(storageKey, JSON.stringify(programs.map(p => p === program ? updated : p)))
      } catch {
        throw new Error('本地存储空间不足或不可用，轨迹已暂停保留，请释放空间后重试停止录制')
      }
      Object.assign(program, updated)
      return clone(program)
    }
    if (parts[2] === 'record') {
      if (!program) throw new Error('示教程序不存在')
      if (!status.teaching || status.state !== 'NORMAL' || !status.connected) throw new Error('请先进入模拟拖动示教')
      if (program.points.length >= 1000) throw new Error('最多记录 1000 个点位')
      if (!recording || (recording.programId && recording.programId !== program.id)) {
        throw new Error('请结束当前录制后再切换程序')
      }
      if (!recording.programId) {
        recording.programId = program.id
        program.recording = {
          first: program.points.length, count: 0,
          origin: {
            joints_deg: recording.joints, speed: 5, dwell_ms: 0,
            hand_action: url.searchParams.get('include_hand') === 'true' ? 'percent' : 'none',
            hand_percent: recording.hand,
          },
        }
      }
      program.recording.count++
      program.points.push({ ...newPoint(), joints_deg: [...status.joints_deg], hand_action: url.searchParams.get('include_hand') === 'true' ? 'percent' : 'none', hand_percent: status.hand_percent })
      program.revision++
      log('已记录模拟点位 ' + program.points.length)
      save()
      return clone(program)
    }
    if (parts[2] === 'preview-reverse') {
      if (!program?.recording || program.id !== previewProgramId) throw new Error('仅可在本次录制编辑期间反向试放')
      const { first, count, origin } = program.recording
      if (!count) throw new Error('录制点位已修改，请重新录制后再试放')
      const reverse = program.points.slice(first, first + count).reverse()
      const last = reverse[0]
      if (last && last.joints_deg.every((v, i) => v === status.joints_deg[i]) &&
          (last.hand_action === 'none' || last.hand_percent === status.hand_percent)) reverse.shift()
      return startTask([...reverse, origin], 1, body.speed_scale, null, '反向试放')
    }
    if (parts[2] === 'run') {
      if (!program) throw new Error('示教程序不存在')
      const index = body.start_index ?? 0
      if (!Number.isInteger(index) || index < 0 || index >= program.points.length) throw new Error('请选择有效的回放起点')
      const origin = program.recording?.origin
      if (body.return_origin === true && !origin) throw new Error('程序未记录起始姿态 P0')
      const result = startTask(program.points.slice(index), body.loops, body.speed_scale, origin,
        '程序回放', null, body.return_origin !== false)
      previewProgramId = null
      return result
    }
    if (!['POST', 'PUT'].includes(method)) throw new Error('离线预览暂不支持该操作')
    if (method === 'PUT' && (!program || body.expected_revision !== program.revision)) throw new Error('程序已变化，请重新载入')
    if (method === 'PUT' && (status.active || status.active_task_id)) throw new Error('请先结束回放')
    if (!body.name?.trim()) throw new Error('请输入程序名称')
    if (!Array.isArray(body.points) || body.points.length > 1000) throw new Error('点位数量不符合要求')
    body.points.forEach(point => validatePoint(point))
    // 编辑后旧的录制区间可能已指向其他点，不能再按旧下标试放。
    let segment = program?.recording ?? null
    if (segment && JSON.stringify(program.points) !== JSON.stringify(body.points)) {
      segment = body.points.length ? { ...segment, first: 0, count: 0 } : null
    }
    const value = { id: program?.id || `program-${Date.now()}-${sequence++}`, name: body.name.trim(),
      note: body.note || '', recording: segment,
      points: clone(body.points), revision: (program?.revision || 0) + 1 }
    if (program) Object.assign(program, value)
    else programs.push(value)
    save()
    return clone(value)
  }
  throw new Error(`离线预览尚未实现此接口：${path}`)
}
