import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import { request } from './api.js'
import { activeFault, makeFaultSnapshot, movementAllowed } from './diagnostics.mjs'
import { controlState, robotStateName } from './controls.mjs'
import { channelNames } from './statusChannel.mjs'
import { createStatusUpdates } from './statusUpdates.mjs'

export function useWorkbench(edition) {
  const state = reactive({ status: {}, health: {}, task: null, busy: false, error: '', notice: '', logs: [], faultSnapshot: null, statusChannel: 'connecting' })
  const connection = reactive({ port: '', baudrate: 115200, ports: [] })
  const dialog = ref(null)
  const confirmed = ref(false)
  const controlBusy = ref(false)
  let confirmResolve
  let noticeTimer
  let lastFaultKey = ''
  const ready = computed(() => state.status.connected && !state.busy && !state.status.active_task_id)
  const canMove = computed(() => movementAllowed(state.status, state.busy))
  const controls = computed(() => controlState(state.status, state.task))
  const robotName = computed(() => robotStateName(state.status, state.task))
  const statusChannelLabel = computed(() => channelNames[state.statusChannel])
  function log(text, direction = 'system', at) {
    state.logs.push({ text, direction, at: at || new Date().toLocaleTimeString('zh-CN', { hour12: false }) })
    if (state.logs.length > 600) state.logs.splice(0, state.logs.length - 600)
  }
  function updateStatus(status) {
    state.status = status
    const fault = activeFault(status)
    if (fault && fault.key !== lastFaultKey) {
      log(fault.title, 'error')
      state.faultSnapshot = makeFaultSnapshot(edition, status, state.task, state.logs)
    }
    lastFaultKey = fault?.key || ''
  }
  const updates = createStatusUpdates({
    request,
    onStatus: updateStatus,
    onTask: (task) => { state.task = task },
    onHealth: (health) => { state.health = health },
    onLogs: (entries) => {
      for (const row of entries) log(row.text, row.direction, row.at.slice(11, 23))
    },
    onError: (message) => { state.error = message },
    onRecovered: () => { if (state.error.startsWith('服务连接失败')) state.error = '' },
    onChannel: (value) => { state.statusChannel = value },
    getTask: () => state.task,
  })
  const refresh = updates.refresh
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
    if (result) updates.resetLogs()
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
    if (value === 'stop') {
      // 模拟任务只走调度接口，真实设备仍独立发送急停，不受其他请求阻塞。
      if (!state.status.simulation) return command('!STOP', false)
      if (!state.status.active_task_id) return
      try {
        const result = await request(`/tasks/${state.status.active_task_id}/control`, 'POST', { command: 'stop' })
        log(result.message)
        await refresh()
      } catch (error) { state.error = error.message; log(error.message, 'error') }
      return
    }
    if (controlBusy.value) return
    const policy = controls.value
    if ((value === 'pause' && !policy.canPause) || (value === 'resume' && !policy.canResume)) {
      state.error = value === 'pause' ? '当前状态不能暂停，请核对设备反馈' : '当前状态不能恢复，请核对设备及残留任务'
      return
    }
    controlBusy.value = true
    try {
      const identifier = state.status.active_task_id || null
      if (value === 'resume') {
        const emergency = controls.value.emergency
        if (!await confirm(emergency ? '解除急停' : '继续已暂停动作', emergency
          ? '请核对故障已处理、手已离开运动区且没有残留动作或队列。解除急停不等于重新开始程序；程序不会自动重放。'
          : '将继续当前暂停的动作或任务，请确认已松手且运动区域安全。')) return
        if (!controls.value.canResume || controls.value.emergency !== emergency ||
          (state.status.active_task_id || null) !== identifier) {
          throw new Error('设备状态已变化，本次未发送恢复指令，请重新核对')
        }
      }
      // HOME 等长请求占用普通操作入口时，暂停与恢复仍须独立提交。
      const deviceCommand = value === 'pause' ? '!PAUSE' : '!RESUME'
      if (!identifier) log(deviceCommand, 'tx')
      const result = identifier
        ? await request(`/tasks/${identifier}/control`, 'POST', { command: value })
        : await request('/device/command', 'POST', { command: deviceCommand, confirmed: true })
      log(result.message)
      await refresh()
    } catch (error) { state.error = error.message; log(error.message, 'error') }
    finally { controlBusy.value = false }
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
    updates.start()
    scan()
  })
  onUnmounted(() => { updates.stop(); clearTimeout(noticeTimer); finishConfirm(false) })
  return { state, connection, dialog, confirmed, controlBusy, controls, ready, canMove, robotName, statusChannelLabel, log, refresh, perform, confirm, finishConfirm, scan, connect, command, control, exportLogs, exportFault }
}
