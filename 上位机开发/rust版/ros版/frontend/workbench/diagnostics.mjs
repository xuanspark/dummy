import { controlState } from './controls.mjs'

const faultNames = {
  node_safety_latched: 'CAN通信安全锁存',
  hand_feedback_timeout: '手爪反馈超时',
  arm_feedback_timeout: '关节反馈超时',
}

export function activeFault(status = {}) {
  if (status.requires_reconnect) {
    return { key: 'reconnect', title: '正在自动重连', detail: '设备已重启，正在刷新端口并重新读取主控、节点和标定状态。' }
  }
  if (status.fault && !['none', 'unknown'].includes(status.fault)) {
    const node = Number(status.fault_detail?.node)
    return {
      key: `${status.fault}:${node || ''}`,
      title: `${node ? `节点${node}：` : ''}${faultNames[status.fault] || status.fault}`,
      detail: '设备已报告故障，请核对现场后处理；不会自动恢复或重发。',
    }
  }
  if (status.state === 'EMERGENCY_STOP') {
    return { key: 'emergency_stop', title: '设备处于急停状态', detail: '先核对设备与任务状态，再由现场决定恢复。' }
  }
  // J7 是可选手爪：离线时保留节点状态提示，但不阻断 J1～J6 的普通运动。
  const offline = (status.nodes || []).filter(node => !node.online && Number(node.id) !== 7)
  if (status.connected && offline.length) {
    return {
      key: `offline:${offline.map(node => node.id).join(',')}`,
      title: `节点${offline.map(node => node.id).join('、')}离线`,
      detail: status.active ? '动作尚在等待，节点已离线；请核对现场，不要继续提交回放。' : '节点反馈异常，点位回放已禁用。',
    }
  }
  if (status.requires_review) {
    return { key: 'review', title: '上次执行结果待核对', detail: '请保留日志并检查实际姿态，不要把超时当作未执行。' }
  }
  if (status.port_open && !status.connected) {
    return { key: 'stale', title: '设备反馈已过期', detail: '串口仍被持有，当前位置与使能信息可能不是最新状态。' }
  }
  return null
}

export function movementAllowed(status = {}, busy = false) {
  const control = controlState(status)
  return Boolean(status.connected && status.enabled === true && !busy && !status.teaching &&
    status.state === 'NORMAL' && status.operation?.state !== 'waiting' &&
    !status.active && !status.active_task_id && !status.queue && !control.pending && !control.paused && !activeFault(status))
}

export function jogAllowed(status = {}, busy = false) {
  const control = controlState(status)
  const armOffline = (status.nodes || []).some(node => Number(node.id) <= 6 && !node.online)
  return Boolean(status.connected && status.enabled === true && !busy && !status.teaching &&
    status.state === 'NORMAL' && status.operation?.state !== 'waiting' &&
    !armOffline && !control.pending && !control.paused && !activeFault(status))
}

export function nodeStates(status = {}) {
  return Array.from({ length: 7 }, (_, index) => {
    const id = index + 1
    const actual = status.nodes?.find(node => node.id === id)
    const stale = !status.connected
    const state = status.simulation ? 'simulation' : stale || !actual ? 'unknown' : actual.online ? 'online' : 'offline'
    const label = ({ simulation: '模拟', unknown: '未采集', online: '在线', offline: '离线' })[state]
    return { id, state, label, title: actual && !stale ? `节点${id} ${label}；反馈年龄 ${actual.age_ms ?? '未知'} ms` : `节点${id} ${label}` }
  })
}

export function makeFaultSnapshot(edition, status, task, logs) {
  return {
    captured_at: new Date().toISOString(),
    edition,
    fault: activeFault(status),
    status: JSON.parse(JSON.stringify(status)),
    task: task ? JSON.parse(JSON.stringify(task)) : null,
    logs: JSON.parse(JSON.stringify(logs.slice(-120))),
  }
}
