// 本文件只参与离线HTML构建，所有请求均在内存与浏览器本地存储中处理。
import { home, jointLimits, newPoint } from '../source/api.js'
import { commandIssue, controlAction } from '../source/commandPolicy.mjs'
export { home, jointLimits, newPoint, taskNames } from '../source/api.js'

const clone = value => JSON.parse(JSON.stringify(value))
const storageKey = 't3-offline-programs-v1'
const status = {
  simulation: true, connected: true, enabled: true, homed: true,
  teaching: false, active: false, active_task_id: null, queue: 0,
  teach_mode: 'OFF', teach_point_supported: true,
  state: 'NORMAL', fault: 'none', requires_review: false,
  joints_deg: [...home], hand_percent: 0, hand_reference: true,
  hand_online: true, hand_enabled: true, hand_calibrated: true, status_age_ms: 0,
  rgb_enabled: true, rgb_mode: 11,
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
const examples = [
  '#STATUS', '#GETJPOS', '#GETLPOS', '#GETSPEED', '#GETCMDMODE', '#ONLINE', '#TEACH_POINT',
  '#CMDMODE 1', '#GETLIMIT all', '#GETPID all', '#SETLIMIT 1 10 5 0.5', '#SETPID 1 30 0 20 0',
  '#OFFSET_J 1', '#REBOOT 1', '!START', '!CLOSE', '!HOME', '!RESET', '!STOP', '!PAUSE', '!RESUME',
  '!TEACH_EDIT', '!TEACH_OFF', '!CALIBRATION', '!HD_O', '!HD_C', '!HD_POS 50', '!HD_I 0.5',
  '!HD_ZERO', '!HD_EN', '!HD_DIS', '!RGB_ON', '!RGB_OFF', '!RGB_MODE 1', '!RGB_CUSTOM 80 200 120',
]
const commands = examples.map(example => ({
  name: example.split(' ')[0], example, description: '离线交互示例，不发送设备指令',
  readonly: /^#(?:GET|STATUS|ONLINE|TEACH_POINT)/.test(example),
}))
const parameters = status.nodes.map(() => ({
  LIMIT: { ACC: 10, SPEED: 5, CURRENT: 0.5 },
  PID: { KP: 30, KI: 0, KD: 20, KV: 0 },
}))
let commandMode = 1
let sequence = 1
let sampleSeq = 0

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
    if (task.target.hand_action === 'open') status.hand_percent = 100
    if (task.target.hand_action === 'close') status.hand_percent = 0
  }
  log(`离线任务：${state === 'succeeded' ? '完成' : '已停止'}，未连接真实设备`)
}

export function readStatus() {
  const task = tasks.get(status.active_task_id)
  if (task?.state === 'running') {
    const fraction = Math.min(1, (Date.now() - task.started_ms) / task.duration_ms)
    task.completed_points = Math.floor(task.total_points * fraction)
    const current = Math.min(task.total_points - 1, task.completed_points)
    task.current_index = task.start_index + current % task.segment_length
    task.current_loop = 1 + Math.floor(current / task.segment_length)
    if (fraction === 1) finish(task, 'succeeded')
  }
  return clone(status)
}

export function readTask(id) { return clone(tasks.get(id) || null) }

function nodeParameters(name, target = 'all', ...args) {
  const nodes = target === 'all' ? status.nodes : status.nodes.filter(node => String(node.id) === target)
  if (!nodes.length) throw new Error('请指定节点 1～7')
  if (name === '#ONLINE') return nodes.map(node => `J${node.id} ${node.online ? '在线' : '离线'}`).join('，')
  const group = name.slice(4)
  const keys = Object.keys(parameters[0][group])
  const selected = keys.includes(args[0]) ? [args.shift()] : keys
  if (name.startsWith('#SET')) {
    const values = args.map(Number)
    if (nodes.length !== 1 || values.length !== selected.length || !values.every(Number.isFinite)) {
      throw new Error('请选择一个节点并填写完整参数')
    }
    selected.forEach((key, index) => { parameters[nodes[0].id - 1][group][key] = values[index] })
  } else if (args.length) throw new Error('查询参数无效')
  return nodes.map(({ id }) => `J${id} ` + selected.map(key => `${key}:${parameters[id - 1][group][key]}`).join(' ')).join('；')
}

function validatePoint(point) {
  if (!Array.isArray(point.joints_deg) || point.joints_deg.length !== 6 ||
      point.joints_deg.some((value, index) => !Number.isFinite(value) || value < jointLimits[index][0] || value > jointLimits[index][1])) {
    throw new Error('关节目标超出允许范围')
  }
  if (!Number.isFinite(point.speed) || point.speed <= 0 || point.speed > 100) throw new Error('速度必须大于 0 且不超过 100')
  if (!['none', 'open', 'close', 'percent'].includes(point.hand_action) ||
      !Number.isFinite(point.hand_percent) || point.hand_percent < 0 || point.hand_percent > 100) {
    throw new Error('手爪动作或开度无效')
  }
  if (!Number.isInteger(point.dwell_ms) || point.dwell_ms < 0 || point.dwell_ms > 3600000 ||
      !Number.isInteger(point.time_ms) || point.time_ms < 0 || point.time_ms > 4294967295) {
    throw new Error('停留时间或录制时间无效')
  }
  if (!['edit', 'manual'].includes(point.kind) || typeof point.note !== 'string' || point.note.length > 1000) {
    throw new Error('点位类型或备注无效')
  }
}

function startTask(points, { loops = 1, speed_scale = 1, start_index = 0 } = {}) {
  if (status.active_task_id) throw new Error('已有离线任务正在运行')
  if (!status.connected || !status.enabled || status.teaching || status.state !== 'NORMAL') throw new Error('当前演示状态不允许运动')
  if (!points.length) throw new Error('请先添加点位')
  points.forEach(point => validatePoint({ ...newPoint(), ...point }))
  if (!Number.isInteger(loops) || loops < 1 || loops > 999) throw new Error('循环次数应为 1～999 的整数')
  if (!Number.isInteger(start_index) || start_index < 0 || start_index >= points.length) throw new Error('起始点无效')
  if (!status.hand_reference && points.slice(start_index).some(point => point.hand_action === 'percent')) {
    throw new Error('J7 开度参考未就绪，启动时会自动建立')
  }
  if (!Number.isFinite(speed_scale) || speed_scale < 0.1 || speed_scale > 3) throw new Error('倍率应为 0.1～3')
  const count = (points.length - start_index) * loops
  const id = `offline-${Date.now()}-${sequence++}`
  const task = { id, state: 'running', completed_points: 0, current_index: start_index, current_loop: 1,
    start_index, segment_length: points.length - start_index, speed_scale,
    total_points: count, loops, started_ms: Date.now(), duration_ms: Math.max(2500, count * 800) / speed_scale,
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
  if (path === '/device/commands') return { commands: clone(commands) }
  if (path === '/device/ports') return { ports: [{ device: '离线演示', description: '本地交互示例' }] }
  if (path === '/device/command') {
    const command = String(body?.command || '').trim()
    if (!command) throw new Error('请输入指令')
    log(command, 'tx')
    const [name, ...args] = command.split(/\s+/)
    const query = commands.find(item => item.name === name)?.readonly
    const issue = !controlAction(command) && commandIssue(status, command)
    if (issue) throw new Error(issue)
    if (query === undefined) throw new Error('离线演示暂不支持该命令')
    let detail = command + ' 已处理'
    if (['#ONLINE', '#GETLIMIT', '#SETLIMIT', '#GETPID', '#SETPID'].includes(name)) {
      detail = nodeParameters(name, ...args)
    } else if (name === '#CMDMODE') {
      const mode = Number(args[0])
      if (args.length !== 1 || !Number.isInteger(mode) || mode < 1 || mode > 4) throw new Error('命令模式应为 1～4')
      commandMode = mode
    } else if (name === '!RGB_ON' || name === '!RGB_OFF') {
      if (args.length) throw new Error('灯光开关不接受参数')
      status.rgb_enabled = name === '!RGB_ON'
      detail = status.rgb_enabled ? '灯光已开启' : '灯光已关闭'
    } else if (name === '!RGB_MODE') {
      if (args.length !== 1 || !/^\d+$/.test(args[0]) || Number(args[0]) > 11) throw new Error('灯效模式应为 0～11 的整数')
      status.rgb_mode = Number(args[0])
      detail = '灯效模式：' + status.rgb_mode
    } else if (name === '!RGB_CUSTOM') {
      if (args.length !== 3 || args.some(value => !/^\d+$/.test(value) || Number(value) > 255)) {
        throw new Error('RGB 需要三个 0～255 的整数')
      }
      status.rgb_mode = 8
      detail = '自定义颜色：' + args.join('，')
    } else if (['#REBOOT', '#OFFSET_J', '!CALIBRATION', '!HD_ZERO'].includes(name)) {
      throw new Error('离线演示不执行重启、零偏或标定')
    } else if (command === '#GETCMDMODE') detail = '命令模式：' + commandMode
    else if (command === '#GETJPOS') detail = '关节位置：' + status.joints_deg.map(value => Number(value).toFixed(2)).join(' ')
    else if (command === '#GETLPOS') detail = '未计算笛卡尔位姿'
    else if (command === '#GETSPEED') detail = '当前速度：' + (status.active ? '未采集' : '0')
    else if (command === '#STATUS') detail = `状态：${status.state}，${status.enabled ? '已使能' : '已失能'}，灯光：${status.rgb_enabled ? '开启' : '关闭'}，模式：${status.rgb_mode}`
    else if (command === '#TEACH_POINT') {
      const sample = await request('/teach/point')
      const values = [...sample.joints_deg, sample.hand_percent].map(value => Number(value).toFixed(2))
      detail = `>${values.join(',')}`
    } else if (command === '!TEACH_OFF' || command === '!TEACH_EDIT') {
      await request('/teach/mode', 'POST', { enabled: command === '!TEACH_EDIT', mode: command.slice(7) })
    } else if (command === '!START') {
      if (!status.hand_reference) {
        if (!status.hand_online || !status.hand_calibrated) throw new Error('J7 离线或未标定，无法建立开度参考')
        // 模拟固件首次启动建参后闭合，已有参考时不重复开合。
        status.hand_percent = 0
        status.hand_reference = true
      }
      status.enabled = true
      status.hand_enabled = true
    } else if (command === '!CLOSE') {
      status.enabled = false
      status.hand_enabled = false
      status.hand_percent = 0
      status.joints_deg = [0, -75, 180, 0, 0, 0]
    } else if (command === '!HOME') status.joints_deg = [...home]
    else if (command === '!RESET') status.joints_deg = [0, -75, 180, 0, 0, 0]
    else if (command === '!HD_EN' || command === '!HD_DIS') status.hand_enabled = command === '!HD_EN'
    else if (command === '!HD_O') { status.hand_percent = 100; status.hand_reference = true }
    else if (command === '!HD_C') status.hand_percent = 0
    else if (command.startsWith('!HD_POS ')) {
      const value = Number(command.split(' ')[1])
      if (!status.hand_reference) throw new Error('J7 开度参考未就绪，启动时会自动建立')
      if (!status.hand_enabled) throw new Error('手爪未使能')
      if (!Number.isInteger(value) || value < 0 || value > 100) throw new Error('手爪开度范围为0～100')
      status.hand_percent = value
    } else if (command === '!STOP') {
      const task = tasks.get(status.active_task_id)
      if (task) finish(task, 'stopped')
      // 演示中急停终止本次任务和采点，恢复不会重放或自动使能。
      status.teaching = false
      status.teach_mode = 'OFF'
      status.requires_review = true
      status.state = 'EMERGENCY_STOP'
    } else if (command === '!RESUME' && status.state === 'EMERGENCY_STOP') {
      status.state = 'NORMAL'
      status.requires_review = false
      status.hand_reference = false
    } else if (command === '!RESUME' || command === '!PAUSE') {
      if (!status.active_task_id) throw new Error('当前没有可操作的离线任务')
      await request(`/tasks/${status.active_task_id}/control`, 'POST', { command: command.slice(1).toLowerCase() })
    }
    const response = command === '#TEACH_POINT' ? detail : '离线演示：' + detail
    log(response)
    return { id: sequence++, command, lines: [response], message: '离线交互完成，未发送设备指令' }
  }
  if (path === '/settings' && method === 'GET') {
    return { record_interval_ms: 200, still_threshold_deg: 0.5, edit_speed_limit: 5 }
  }
  if (['/teach/prepare', '/teach/mode', '/teach/point'].includes(path)) {
    if (!status.connected || status.active || status.active_task_id || status.queue ||
        status.state !== (status.teaching ? 'TEACHING' : 'NORMAL') || status.requires_review ||
        status.fault !== 'none' || status.nodes.some(node => !node.online)) {
      throw new Error('请先确认模拟机械臂已连接、空闲且无故障')
    }
    if (path === '/teach/point') {
      if (!status.teaching) throw new Error('请先进入示教')
      return { ...readStatus(), hand_valid: status.hand_reference && status.hand_calibrated && Number.isFinite(status.hand_percent),
        sample_seq: ++sampleSeq, sample_ms: Date.now() }
    }
    const prepare = path === '/teach/prepare'
    const mode = prepare ? 'EDIT' : body.mode ?? (body.enabled ? 'DRAG' : 'OFF')
    if (!prepare && (!['OFF', 'EDIT', 'DRAG'].includes(mode) || body.enabled !== (mode !== 'OFF'))) {
      throw new Error('示教开关与子模式不一致')
    }
    if (prepare && status.teaching) throw new Error('已经处于示教状态')
    if ((!status.teaching && mode !== 'OFF') || mode === 'DRAG') {
      if (!status.enabled) throw new Error('请先使能模拟机械臂')
      if (home.some((angle, index) => !Number.isFinite(status.joints_deg[index]) ||
          Math.abs(angle - status.joints_deg[index]) > 0.5)) {
        throw new Error('请先在运动控制中执行 HOME，到位后再进入示教')
      }
    }
    if (prepare) return { ready: true, simulation: true }
    if (mode === 'DRAG' && body.supported_by_operator !== true) throw new Error('请先确认已扶稳机械臂')
    if (status.teaching || body.enabled) {
      status.enabled = mode !== 'DRAG'
      status.hand_enabled = status.enabled
    }
    status.teaching = body.enabled
    status.teach_mode = mode
    status.state = status.teaching ? 'TEACHING' : 'NORMAL'
    return readStatus()
  }
  if (path === '/motion' && method === 'POST') return startTask([body])
  if (parts[0] === 'tasks') {
    const task = tasks.get(parts[1])
    if (!task) throw new Error('离线任务不存在')
    if (parts[2] === 'control') {
      if (task.id !== status.active_task_id) throw new Error('离线任务已结束')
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
      if (program.points.length >= 1000) throw new Error('程序点位已达 1000 个')
      const sample = await request('/teach/point')
      const hand = url.searchParams.get('include_hand') !== 'false'
      if (sample.teach_mode !== 'DRAG' || (hand && !sample.hand_valid)) throw new Error('拖动示教反馈无效')
      const point = { ...newPoint(), kind: 'manual', joints_deg: sample.joints_deg,
        hand_action: hand ? 'percent' : 'none', hand_percent: hand ? sample.hand_percent : 0 }
      validatePoint(point)
      program.points.push(point)
      program.revision++
      save()
      return clone(program)
    }
    if (parts[2] === 'run') {
      if (!program) throw new Error('示教程序不存在')
      return startTask(program.points, body)
    }
    if (method === 'DELETE') {
      if (!program) throw new Error('示教程序不存在')
      if (status.active_task_id || status.active || status.queue) throw new Error('程序执行期间不能删除程序')
      programs = programs.filter(item => item.id !== program.id)
      save()
      return { id: program.id, deleted: true }
    }
    if (!['POST', 'PUT'].includes(method)) throw new Error('离线预览暂不支持该操作')
    if (method === 'PUT' && (!program || body.expected_revision !== program.revision)) throw new Error('程序已变化，请重新载入')
    if (!body.name?.trim() || body.name.length > 100) throw new Error('程序名称必须为 1～100 字')
    if (programs.some(item => item !== program && item.name === body.name.trim())) throw new Error('程序名称已存在')
    if ((body.note ?? '').length > 2000) throw new Error('程序备注不能超过 2000 字')
    if (!Array.isArray(body.points) || body.points.length > 1000) throw new Error('点位数量不符合要求')
    const points = body.points.map(point => ({ ...newPoint(), ...point }))
    points.forEach(validatePoint)
    const value = { id: program?.id || `program-${Date.now()}-${sequence++}`, name: body.name.trim(),
      note: body.note || '', points: clone(points), revision: (program?.revision || 0) + 1 }
    if (program) Object.assign(program, value)
    else programs.push(value)
    save()
    return clone(value)
  }
  throw new Error(`离线预览尚未实现此接口：${path}`)
}
