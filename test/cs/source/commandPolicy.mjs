import { activeFault } from './diagnostics.mjs'

const queries = new Set([
  '#STATUS', '#GETJPOS', '#GETLPOS', '#GETSPEED', '#GETCMDMODE',
  '#GETLIMIT', '#GETPID', '#ONLINE', '#TEACH_POINT',
])
const directSettings = new Set([
  '#CMDMODE', '#SETLIMIT', '#SETPID',
  '!HD_I', '!RGB_ON', '!RGB_OFF', '!RGB_MODE', '!RGB_CUSTOM',
])
const maintenance = new Set([...directSettings, '#OFFSET_J', '#REBOOT', '!HD_ZERO'])
const controls = new Map([['!STOP', 'stop'], ['!PAUSE', 'pause'], ['!RESUME', 'resume']])

export function isQuery(command) {
  return queries.has(command.split(/\s+/, 1)[0])
}

// 常规设置由点击或回车直接提交，仍按写入检查设备状态。
export function needsCommandConfirmation(command) {
  const name = command.split(/\s+/, 1)[0]
  return !queries.has(name) && !directSettings.has(name)
}

export function controlAction(command) {
  return controls.get(command)
}

export function sameDevice(before, after) {
  return before.log_session_id === after.log_session_id && before.port === after.port &&
    before.simulation === after.simulation && before.connected === after.connected
}

function freshNodes(nodes) {
  return nodes?.length === 7 && nodes.every((node, index) => node.id === index + 1 &&
    node.online === true && Number.isFinite(node.age_ms) && node.age_ms >= 0 && node.age_ms <= 250)
}

// 按钮和终端共用同一套设备前置条件。急停、暂停与恢复走单独的控制入口。
export function commandIssue(status, command) {
  if (!command.trim() || /[\r\n\0]/.test(command)) return '每次只能发送一条非空命令'
  if (!status.connected) return '请先连接设备'
  if (isQuery(command)) return ''
  const name = command.split(/\s+/, 1)[0]
  if (name === '!TEACH_DRAG' || name === '!TEACH_ON') return '请在示教控制页核验 HOME 并确认扶稳，再进入拖动示教'
  if (name === '!TEACH_OFF' && !status.teaching) return '当前未处于示教状态'
  const fault = activeFault(status)
  if (fault) return fault.title
  if (status.active_task_id || status.active || status.queue || status.operation?.state === 'waiting') {
    return '请等待当前任务和设备操作完成'
  }
  if (status.teaching) {
    if (name === '!TEACH_OFF' || name === '!TEACH_EDIT') return ''
    if (!(name.startsWith('&') && status.teach_mode === 'EDIT')) return '请先退出示教'
  } else if (status.state !== 'NORMAL' || status.fault !== 'none') {
    return '请先核对设备状态和故障'
  }
  if (maintenance.has(name)) {
    if (status.teach_mode !== 'OFF') return '请核对示教模式'
    if (status.enabled !== false || status.hand_enabled === true) return '请先确认机械臂和手爪均已失能'
    if (!freshNodes(status.nodes)) return '请核对七个节点的在线状态和反馈时间'
  } else if (name !== '!START' && status.enabled !== true) {
    return '请先启动机械臂，等待使能反馈'
  }
  if (name === '!HD_POS' && (!status.hand_reference || !Number.isFinite(status.hand_percent))) {
    return 'J7 开度参考未就绪，启动时会自动建立，请核对设备反馈'
  }
  if (['!HD_O', '!HD_C', '!HD_POS'].includes(name) && status.hand_enabled === false) return '请先使能手爪'
  return ''
}

export function commandPrompt(command) {
  const [name, node] = command.split(/\s+/)
  const target = Number(node) === 0 ? 'REF 主控' : node ? 'J' + node : 'REF 主控和全部节点'
  const prefix = '即将执行 ' + command + '。'
  switch (name) {
    case '!START':
      return '启动将回到 REST。若缺少 J7 开度参考，手爪将自动张开再闭合。请确认手爪空载、运动区域已清空。'
    case '!CALIBRATION':
      return '将按当前位置重写六轴零偏并运动至 REST。请确认已人工对齐 HOME，运动区域已清空。'
    case '!HD_ZERO':
      return '手爪将自动开合并改写原标定。请确认机械臂失能，手爪空载且没有遮挡。'
    case '#OFFSET_J':
      return prefix + '将把当前位置写为永久零偏。' +
        (node === 'all' || Number(node) === 7 ? '原手爪标定会失效。' : '') +
        (node === 'all' ? '全部节点和主控将重启，需重新连接。' : '') + '请确认已对齐零点。'
    case '#REBOOT':
      return prefix + target + '将重启，请核对失能和上电状态。' +
        (node && Number(node) !== 0 ? '收到应答后仍需查询节点状态。' : '重启后请重新连接并核对设备和标定。')
    case '!TEACH_EDIT':
    case '!TEACH_OFF':
      return prefix + '请先扶稳机械臂，切换后将按当前位置重新使能。'
    default:
      return prefix + (maintenance.has(name) ? '请核对失能状态、节点和参数。' : '请核对设备和参数，确认运动区域已清空。')
  }
}
