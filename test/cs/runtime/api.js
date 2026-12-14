// 本文件只参与离线HTML构建，所有请求均在内存与浏览器本地存储中处理。
import { home, jointLimits, newPoint } from '../source/api.js'
export { home, jointLimits, newPoint, taskNames } from '../source/api.js'

const clone = value => JSON.parse(JSON.stringify(value))
const storageKey = 't3-offline-programs-v1'
const status = {
  simulation: true, connected: true, enabled: true, homed: true,
  teaching: false, active: false, active_task_id: null, queue: 0,
  state: 'NORMAL', fault: 'none', requires_review: false,
  joints_deg: [...home], hand_percent: 0, hand_reference: true,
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
  if (state === 'succeeded') {
    task.completed_points = task.total_points
    status.joints_deg = [...task.target.joints_deg]
    if (task.target.hand_action === 'percent') status.hand_percent = task.target.hand_percent
  }
  log(`离线任务：${state === 'succeeded' ? '完成' : '已停止'}，未连接真实设备`)
}

export function readStatus() {
  const task = tasks.get(status.active_task_id)
  if (task?.state === 'running') {
    const fraction = Math.min(1, (Date.now() - task.started_ms) / task.duration_ms)
    task.completed_points = Math.floor(task.total_points * fraction)
    task.current_index = Math.min(task.total_points - 1, task.completed_points)
    if (fraction === 1) finish(task, 'succeeded')
  }
  return clone(status)
}

export function readTask(id) { return clone(tasks.get(id) || null) }

function validatePoint(point) {
  if (!Array.isArray(point.joints_deg) || point.joints_deg.length !== 6 ||
      point.joints_deg.some((value, index) => !Number.isFinite(value) || value < jointLimits[index][0] || value > jointLimits[index][1])) {
    throw new Error('关节目标超出允许范围')
  }
  if (!Number.isFinite(point.speed) || point.speed <= 0 || point.speed > 30) throw new Error('速度请输入大于0且不超过30的数值')
}

function startTask(points, loops = 1) {
  if (status.active_task_id) throw new Error('已有离线任务正在运行')
  if (!status.enabled || status.teaching || status.state !== 'NORMAL') throw new Error('当前演示状态不允许运动')
  if (!points.length) throw new Error('请先添加点位')
  points.forEach(validatePoint)
  if (!Number.isInteger(loops) || loops < 1) throw new Error('循环次数必须是正整数')
  const id = `offline-${Date.now()}-${sequence++}`
  const task = { id, state: 'running', completed_points: 0, current_index: 0, current_loop: 1,
    total_points: points.length * loops, loops, started_ms: Date.now(), duration_ms: Math.max(2500, points.length * loops * 800),
    target: clone(points.at(-1)), error: null }
  tasks.set(id, task)
  status.active_task_id = id
  status.active = true
  log('离线演示任务已开始；仅更新页面示例数据')
  return { task_id: id, message: '离线演示任务已提交' }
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
  if (path === '/device/command') {
    const command = String(body?.command || '').trim()
    if (!command) throw new Error('请输入指令')
    log(command, 'tx')
    if (command === '!START') status.enabled = true
    else if (command === '!CLOSE') { status.enabled = false; status.joints_deg = [0, -75, 180, 0, 0, 0] }
    else if (command === '!HOME') status.joints_deg = [...home]
    else if (command === '!RESET') status.joints_deg = [0, -75, 180, 0, 0, 0]
    else if (command === '!HD_O') { status.hand_percent = 100; status.hand_reference = true }
    else if (command === '!HD_C') status.hand_percent = 0
    else if (command.startsWith('!HD_POS ')) {
      const value = Number(command.split(' ')[1])
      if (!Number.isFinite(value) || value < 0 || value > 100) throw new Error('手爪开度范围为0～100')
      status.hand_percent = value
    } else if (command === '!STOP') {
      const task = tasks.get(status.active_task_id)
      if (task) finish(task, 'stopped')
      status.state = 'EMERGENCY_STOP'
    } else if (command === '!RESUME') status.state = 'NORMAL'
    const response = command === '#GETJPOS' ? `离线示例关节位置：${status.joints_deg.join(' ')}`
      : command === '#STATUS' ? `离线示例状态：${status.state}` : `离线演示：${command} 已处理`
    log(response)
    return { id: sequence++, command, lines: [response], message: '离线交互完成，未发送设备指令' }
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
    if (body.enabled || status.teaching) status.enabled = !body.enabled
    status.teaching = Boolean(body.enabled)
    return { message: status.teaching ? '已进入离线示教' : '已结束离线示教' }
  }
  if (path === '/motion' && method === 'POST') return startTask([body])
  if (parts[0] === 'tasks') {
    const task = tasks.get(parts[1])
    if (!task) throw new Error('离线任务不存在')
    if (parts[2] === 'control') {
      if (body.command === 'pause' && task.state === 'running') {
        task.remaining_ms = Math.max(1, task.duration_ms - (Date.now() - task.started_ms))
        task.state = 'paused'
        status.state = 'PAUSED'
      } else if (body.command === 'resume' && task.state === 'paused') {
        task.started_ms = Date.now() - (task.duration_ms - task.remaining_ms)
        task.state = 'running'
        status.state = 'NORMAL'
      } else if (['stop', 'cancel'].includes(body.command)) finish(task, body.command === 'stop' ? 'stopped' : 'canceled')
      else throw new Error('当前离线任务状态不支持该操作')
      return { message: '离线任务状态已更新' }
    }
    return clone(task)
  }
  if (parts[0] === 'programs') {
    const program = programs.find(item => item.id === parts[1])
    if (parts.length === 1 && method === 'GET') return clone(programs.map(item => ({ ...item, point_count: item.points.length })))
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
    if (method === 'DELETE') {
      if (!program) throw new Error('示教程序不存在')
      programs = programs.filter(item => item.id !== program.id)
      save()
      return { id: program.id, deleted: true }
    }
    if (!['POST', 'PUT'].includes(method)) throw new Error('离线预览暂不支持该操作')
    if (method === 'PUT' && (!program || body.expected_revision !== program.revision)) throw new Error('程序已变化，请重新载入')
    if (!body.name?.trim()) throw new Error('请输入程序名称')
    if (!Array.isArray(body.points) || body.points.length > 1000) throw new Error('点位数量不符合要求')
    body.points.forEach(validatePoint)
    const value = { id: program?.id || `program-${Date.now()}-${sequence++}`, name: body.name.trim(),
      note: body.note || '', points: clone(body.points), revision: (program?.revision || 0) + 1 }
    if (program) Object.assign(program, value)
    else programs.push(value)
    save()
    return clone(value)
  }
  throw new Error(`离线预览尚未实现此接口：${path}`)
}
