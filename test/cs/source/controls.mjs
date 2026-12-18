const terminalStates = new Set(['succeeded', 'failed', 'stopped', 'canceled', 'interrupted'])

export function controlState(status = {}, task = null) {
  const taskActive = Boolean(status.active_task_id)
  const taskState = task?.id === status.active_task_id ? task?.state : null
  const emergency = status.state === 'EMERGENCY_STOP'
  const pending = status.state === 'PAUSE_PENDING'
  const paused = !emergency && !pending && (status.state === 'PAUSED' || (taskActive && taskState === 'paused'))
  const fault = status.fault && !['none', 'unknown'].includes(status.fault)
  const offline = (status.nodes || []).some(node => !node.online)
  const blocked = !status.connected || fault || offline || status.teaching
  const moving = Boolean(status.active || status.queue || (taskActive && !terminalStates.has(taskState)))
  return {
    emergency,
    pending,
    paused,
    canStop: Boolean(status.connected),
    canPause: Boolean(!blocked && !status.requires_review && !emergency && !pending && !paused && moving),
    canResume: Boolean(!blocked && (emergency
      ? !taskActive && !status.active && !status.queue
      : paused && !status.requires_review)),
    resumeLabel: emergency ? '解除急停' : '继续运行',
    resumeTitle: emergency
      ? '核对现场及残留任务后解除急停，不自动重放程序'
      : pending ? '等待设备确认已暂停' : '继续已暂停的动作或任务',
  }
}

export function robotStateName(status = {}, task = null) {
  if (!status.connected) return '设备离线'
  if (status.state === 'EMERGENCY_STOP') return '急停锁定'
  if (status.fault && !['none', 'unknown'].includes(status.fault)) return '设备故障'
  if (status.requires_review) return '结果待核对'
  const control = controlState(status, task)
  if (control.pending) return '暂停请求处理中'
  if (control.paused) return '已暂停'
  if (status.teaching) return status.teach_mode === 'EDIT' ? '编辑示教' : '拖动示教'
  if (status.active_task_id || status.active) return task?.state === 'dwelling' ? '点位停留' : '运行中'
  return status.enabled ? '已使能 · 就绪' : '已失能 · 待机'
}
