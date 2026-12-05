import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import { request, taskNames } from './api.js'
import { activeFault, makeFaultSnapshot, movementAllowed } from './diagnostics.mjs'

export function useWorkbench(edition) {
  const state = reactive({ status: {}, health: {}, task: null, busy: false, error: '', notice: '', logs: [], faultSnapshot: null })
  const connection = reactive({ port: '', baudrate: 115200, ports: [] })
  const dialog = ref(null)
  const confirmed = ref(false)
  let confirmResolve
  let timer
  let cursor = 0
  let polling = false
  let noticeTimer
  let lastFaultKey = ''
  const ready = computed(() => state.status.connected && !state.busy && !state.status.active_task_id)
  const canMove = computed(() => movementAllowed(state.status, state.busy))
  const robotName = computed(() => {
    const status = state.status
    if (!status.connected) return '设备离线'
    if (status.requires_review) return '结果待核对'
    if (status.state === 'EMERGENCY_STOP') return '急停锁定'
    if (status.fault && status.fault !== 'none') return '设备故障'
    if (status.teaching) return '拖动示教'
    if (status.active_task_id || status.active) return taskNames[state.task?.state] || '运行中'
    return status.enabled ? '已使能 · 就绪' : '已失能 · 待机'
  })
  function log(text, direction = 'system', at) {
    state.logs.push({ text, direction, at: at || new Date().toLocaleTimeString('zh-CN', { hour12: false }) })
    if (state.logs.length > 600) state.logs.splice(0, state.logs.length - 600)
  }
  async function refresh() {
    if (polling) return
    polling = true
    try {
      const [status, health] = await Promise.all([request('/status'), request('/health')])
      state.status = status
      state.health = health
      const identifier = status.active_task_id || state.task?.id
      if (identifier) state.task = await request(`/tasks/${identifier}`)
      if (!status.simulation && health.runtime !== 'local_simulation') {
        const result = await request(`/device/logs?after=${cursor}`)
        if (result.cursor < cursor) cursor = 0
        else {
          for (const row of result.entries) log(row.text, row.direction, row.at.slice(11, 23))
          cursor = result.cursor
        }
      }
      if (state.error.startsWith('服务连接失败')) state.error = ''
    } catch (error) {
      state.status = { ...state.status, connected: false }
      state.error = `服务连接失败：${error.message}`
    } finally {
      const fault = activeFault(state.status)
      if (fault && fault.key !== lastFaultKey) {
        log(fault.title, 'error')
        state.faultSnapshot = makeFaultSnapshot(edition, state.status, state.task, state.logs)
      }
      lastFaultKey = fault?.key || ''
      polling = false
    }
  }
  async function perform(action, message) {
    if (state.busy) return
    state.busy = true
    state.error = ''
    state.notice = ''
    try {
      const result = await action()
      if (result?.task_id) state.task = await request(`/tasks/${result.task_id}`)
      state.notice = message || result?.message || '操作完成'
      clearTimeout(noticeTimer)
      noticeTimer = setTimeout(() => { state.notice = '' }, 4500)
      log(state.notice)
      await refresh()
      return result
    } catch (error) {
      state.error = error.message
      log(error.message, 'error')
      return null
    } finally {
      state.busy = false
    }
  }
  function confirm(title, message) {
    confirmed.value = false
    dialog.value = { title, message }
    return new Promise((resolve) => { confirmResolve = resolve })
  }
  function finishConfirm(accepted) {
    dialog.value = null
    confirmResolve?.(accepted)
    confirmResolve = null
  }
  async function scan() {
    return perform(async () => {
      const result = await request('/device/ports')
      connection.ports = result.ports
      if (!connection.port && result.ports.length) connection.port = result.ports[0].device
      return { message: result.ports.length ? `发现 ${result.ports.length} 个串口` : '未发现串口，请连接设备后刷新' }
    })
  }
  async function connect() {
    const disconnecting = (state.status.port_open || state.status.connected) && !state.status.simulation
    if (disconnecting && !state.status.connected && !await confirm('断开异常连接', '当前设备状态已过期。断开串口不会证明机械臂已经停止，请先在现场核对状态，再重新连接。')) return
    const result = await perform(() => request(`/device/${disconnecting ? 'disconnect' : 'connect'}`, 'POST', disconnecting ? undefined : {
      port: connection.port, baudrate: Number(connection.baudrate),
    }))
    if (result) cursor = 0
  }
  async function command(value, ask = true) {
    const query = /^#(?:GET|STATUS|ONLINE)/.test(value)
    const urgent = value === '!STOP'
    if (!query && !urgent && ask && !await confirm('确认设备操作', `即将执行 ${value}。请确认机械臂与手爪运动区域已清空；进入示教前请扶稳机械臂。`)) return
    const action = () => request('/device/command', 'POST', { command: value, confirmed: !query })
    log(value, 'tx')
    if (urgent) {
      try {
        const result = await action()
        log(result.message)
        await refresh()
      } catch (error) { state.error = error.message; log(error.message, 'error') }
      return
    }
    return perform(action)
  }
  async function control(value) {
    if (value === 'stop') return command('!STOP', false)
    const identifier = state.status.active_task_id
    if (!identifier) return command(value === 'pause' ? '!PAUSE' : value === 'resume' ? '!RESUME' : '!STOP')
    // 急停和停止可在其他请求等待应答时独立提交。
    try {
      const result = await request(`/tasks/${identifier}/control`, 'POST', { command: value })
      log(result.message)
      await refresh()
    } catch (error) { state.error = error.message; log(error.message, 'error') }
  }
  function exportLogs() {
    const blob = new Blob([state.logs.map(row => `${row.at}\t${row.direction}\t${row.text}`).join('\n')], { type: 'text/plain;charset=utf-8' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `机械臂终端日志-${new Date().toISOString().slice(0, 10)}.txt`
    link.click()
    URL.revokeObjectURL(link.href)
  }
  function exportFault() {
    if (!state.faultSnapshot) return
    const blob = new Blob([JSON.stringify(state.faultSnapshot, null, 2)], { type: 'application/json;charset=utf-8' })
    const link = document.createElement('a')
    const url = URL.createObjectURL(blob)
    link.href = url
    link.download = `机械臂故障快照-${edition === 'ros2' ? 'ROS2版' : '普通版'}-${Date.now()}.json`
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  onMounted(() => {
    log(`${edition === 'ros2' ? 'ROS 2 版' : '普通版'}工作台已就绪，请连接设备`)
    refresh()
    scan()
    timer = setInterval(refresh, 650)
  })
  onUnmounted(() => { clearInterval(timer); clearTimeout(noticeTimer); finishConfirm(false) })
  return { state, connection, dialog, confirmed, ready, canMove, robotName, log, refresh, perform, confirm, finishConfirm, scan, connect, command, control, exportLogs, exportFault }
}
