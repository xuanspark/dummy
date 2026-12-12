// 本文件只参与离线HTML构建，所有请求均在内存与浏览器本地存储中处理。
import { home, jointLimits, newPoint } from '../../cs/source/api.js'
import { movementAllowed } from '../../cs/source/diagnostics.mjs'
import { createPlayback } from './Playback.js'
import { solvePose } from './Cartesian.js'
export { home, jointLimits, newPoint, taskNames } from '../../cs/source/api.js'

const clone = value => JSON.parse(JSON.stringify(value))
const storageKey = 't3-split-layout-programs-v1'
export const restPose = Object.freeze([0, -75, 180, 0, 0, 0])
const status = {
  simulation: true, connected: true, enabled: true, homed: false,
  teaching: false, active: false, active_task_id: null, queue: 0,
  state: 'NORMAL', fault: 'none', requires_review: false,
  joints_deg: [...restPose], hand_percent: 0, hand_reference: true,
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
  return clone(status)
}

export function readTask(id) { return clone(tasks.get(id) || null) }

function validatePoint(point, maxSpeed = 30) {
  if (!Array.isArray(point.joints_deg) || point.joints_deg.length !== 6 ||
      point.joints_deg.some((value, index) => !Number.isFinite(value) || value < jointLimits[index][0] || value > jointLimits[index][1])) {
    throw new Error('关节目标超出允许范围')
  }
  if (!Number.isFinite(point.speed) || point.speed <= 0 || point.speed > maxSpeed) throw new Error('运动速度超出允许范围')
  if (point.hand_action === 'percent' && (!Number.isFinite(point.hand_percent) ||
    point.hand_percent < 0 || point.hand_percent > 100)) throw new Error('手爪开度范围为0～100')
  if (!Number.isFinite(point.dwell_ms ?? 0) || point.dwell_ms < 0) throw new Error('停留时间无效')
}

// 只调整模拟姿态，连续拖动不创建排队任务。
export function slideJoint(axis, angle, speed) {
  if (!status.simulation || status.state !== 'NORMAL' || !movementAllowed(status)) return
  if (!Number.isInteger(axis) || !jointLimits[axis]) throw new Error('关节编号无效')
  const joints = [...status.joints_deg]
  joints[axis] = angle
  validatePoint({ joints_deg: joints, speed })
  status.joints_deg = joints
  log(`离线滑动：J${axis + 1} → ${angle.toFixed(1)}°，速度 ${speed}`)
}

export function slideHand(value) {
  if (!movementAllowed(status) || !Number.isFinite(value) || value < 0 || value > 100) return
  status.hand_percent = value
  log('离线滑动：J7 → ' + value + '%', 'tx')
}

function startTask(points, loops = 1) {
  if (status.active) throw new Error('已有离线动作正在运行')
  if (!status.enabled || status.teaching || status.state !== 'NORMAL') throw new Error('当前演示状态不允许运动')
  if (!points.length) throw new Error('请先添加点位')
  points.forEach(point => validatePoint(point))
  if (!Number.isInteger(loops) || loops < 1) throw new Error('循环次数必须是正整数')
  const id = `offline-${Date.now()}-${sequence++}`
  const task = { id, state: 'running', completed_points: 0, current_index: 0, current_loop: 1,
    total_points: points.length * loops, loops, started_ms: Date.now(),
    target: clone(points.at(-1)), error: null }
  tasks.set(id, task)
  status.active_task_id = id
  playback.enqueue(clone(points), () => finish(task, 'succeeded'), task)
  log('离线演示任务已开始；仅更新页面示例数据')
  return { task_id: id, message: '离线演示任务已提交' }
}

function commandPoints(command) {
  if (command === '!HOME') return [{ joints_deg: home }]
  if (command === '!START' || command === '!RESET') return [{ joints_deg: restPose }]
  if (command === '!CLOSE') return [{ joints_deg: restPose }, { hand_action: 'close' }]
  if (command === '!HD_O') return [{ hand_action: 'open' }]
  if (command === '!HD_C') return [{ hand_action: 'close' }]
  if (command === '!HD_ZERO') return [{ hand_action: 'open' }, { hand_action: 'close' }]
  if (/^!HD_POS\b/.test(command)) {
    const value = Number(command.split(/\s+/).slice(1).join(' ') || NaN)
    if (!Number.isFinite(value) || value < 0 || value > 100) throw new Error('手爪开度范围为0～100')
    return [{ hand_action: 'percent', hand_percent: value }]
  }
  if (/^[&>@]/.test(command)) {
    const values = command.slice(1).split(',').map(s => s.trim() ? Number(s) : NaN)
    if (![6, 7].includes(values.length) || !values.every(Number.isFinite)) throw new Error('请输入六个坐标及可选速度')
    const joints = command[0] === '@' ? solvePose(values, status.joints_deg) : values.slice(0, 6)
    const point = { joints_deg: joints, speed: values[6] ?? 5 }
    validatePoint(point, 100)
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
    if (status.active) throw new Error('请先结束离线任务')
    status.connected = false
    return { status: readStatus(), message: '已断开离线示例' }
  }
  if (path === '/device/command') {
    const command = String(body?.command || '').trim()
    if (!command) throw new Error('请输入指令')
    log(command, 'tx')
    const points = commandPoints(command)
    if (points) {
      if (status.state !== 'NORMAL' || status.active_task_id || !status.connected || status.teaching) {
        throw new Error('当前状态不能执行离线运动')
      }
      playback.enqueue(points, () => {
        if (command === '!START') status.enabled = true
        if (command === '!CLOSE') status.enabled = false
        if (points[0].joints_deg) status.homed = command === '!HOME'
        if (command === '!HD_O') status.hand_reference = true
        log('离线动作完成：' + command)
      })
      return { id: sequence++, command, lines: [], message: '已接收离线动作' }
    }
    control(command)
    const response = command === '#GETJPOS' ? `离线示例关节位置：${status.joints_deg.join(' ')}`
      : command === '#STATUS' ? `离线示例状态：${status.state}` : `离线演示：${command} 已处理`
    log(response)
    return { id: sequence++, command, lines: [response], message: '离线交互完成，未发送设备指令' }
  }
  if (path === '/teach/mode') {
    status.teaching = Boolean(body.enabled)
    return { message: status.teaching ? '已进入离线示教' : '已结束离线示教' }
  }
  if (path === '/motion' && method === 'POST') return startTask([body])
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
    if (method === 'GET') {
      if (!program) throw new Error('示教程序不存在')
      return clone(program)
    }
    if (parts[2] === 'record') {
      if (!program) throw new Error('示教程序不存在')
      program.points.push({ ...newPoint(), joints_deg: [...status.joints_deg], hand_action: url.searchParams.get('include_hand') === 'true' ? 'percent' : 'none', hand_percent: status.hand_percent })
      program.revision++
      save()
      return clone(program)
    }
    if (parts[2] === 'run') {
      if (!program) throw new Error('示教程序不存在')
      return startTask(program.points.slice(body.start_index || 0), body.loops || 1)
    }
    if (!['POST', 'PUT'].includes(method)) throw new Error('离线预览暂不支持该操作')
    if (method === 'PUT' && (!program || body.expected_revision !== program.revision)) throw new Error('程序已变化，请重新载入')
    if (!body.name?.trim()) throw new Error('请输入程序名称')
    if (!Array.isArray(body.points) || body.points.length > 1000) throw new Error('点位数量不符合要求')
    body.points.forEach(point => validatePoint(point))
    const value = { id: program?.id || `program-${Date.now()}-${sequence++}`, name: body.name.trim(),
      note: body.note || '', points: clone(body.points), revision: (program?.revision || 0) + 1 }
    if (program) Object.assign(program, value)
    else programs.push(value)
    save()
    return clone(value)
  }
  throw new Error(`离线预览尚未实现此接口：${path}`)
}
