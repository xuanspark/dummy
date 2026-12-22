import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import { request } from './api.js'
import { createCommandConfirmation } from './commandConfirmation.mjs'
import { activeFault, makeFaultSnapshot, movementAllowed } from './diagnostics.mjs'
import { controlState, robotStateName } from './controls.mjs'
import { commandIssue, commandPrompt, controlAction, isQuery, needsCommandConfirmation, sameDevice } from './commandPolicy.mjs'
import { channelLabel } from './statusChannel.mjs'
import { createStatusUpdates } from './statusUpdates.mjs'
import { connectionPolicy, createDeviceConnection, syncConnectionStatus } from './deviceConnection.mjs'
import { terminalExportText } from './terminalCommands.mjs'
import { createTerminalLog } from './terminalLog.mjs'

export function useWorkbench(edition, backendName = '') {
  const state = reactive({
    status: {}, health: {}, task: null, busy: false, serviceOffline: false,
    logs: [], faultSnapshot: null, statusChannel: 'connecting', commands: [],
    motion_speed: 5,
  })
  const connection = reactive({
    port: '', baudrate: 115200, ports: [], phase: '', scanning: false, scanned: false, scanFailed: false,
  })
  const connectionControls = computed(() => connectionPolicy(state.status, connection, state.busy || state.serviceOffline))
  const portIssue = computed(() => {
    if (state.serviceOffline) return { label: '服务离线', title: '后端服务未连接' }
    if (state.status.bridge_online === false) {
      return { label: '桥离线', title: state.status.last_error || 'ROS 2 适配节点未连接' }
    }
    if (connection.scanFailed) return { label: '扫描失败', title: '端口扫描失败，请刷新端口' }
    if (!connection.scanned) return { label: '识别中', title: '正在识别设备端口' }
    if (connection.ports.length) return null
    const title = edition === 'ros2' ? 'ROS 未识别到主控，请检查 USB 是否已连接到虚拟机' : '本机未识别到主控，请检查 USB 连接'
    return { label: '未识别', title }
  })
  const dialog = ref(null)
  const toast = ref(null)
  const confirmed = ref(false)
  const controlBusy = ref(false)
  const commandConfirmation = createCommandConfirmation()
  let confirmResolve
  let lastFaultKey = ''
  const ready = computed(() => !state.serviceOffline && state.status.connected && !state.busy && !controlBusy.value)
  const canMove = computed(() => ready.value && movementAllowed(state.status))
  const controls = computed(() => controlState(state.status, state.task))
  const robotName = computed(() => robotStateName(state.status, state.task))
  const statusChannelLabel = computed(() => state.health.runtime === 'offline_preview'
    ? '本地模拟' : channelLabel(state.statusChannel))
  const terminalLog = createTerminalLog({ getRows: () => state.logs, setRows: rows => { state.logs = rows } })
  const log = terminalLog.log
  const clearLogs = terminalLog.clear
  function hasCommandTx(value) {
    const command = String(value ?? '').trim()
    return state.logs.some(entry => entry.direction === 'tx' &&
      String(entry.text).replace(/^T:\d+\s+/, '').trim() === command)
  }
  function recordCommandAttempt(value) {
    if (!hasCommandTx(value)) log(String(value).trim(), 'tx')
  }
  let toastTimer
  function showToast(message) {
    toast.value = message
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => { toast.value = null }, 1600)
  }
  let loadingCommands = false
  let commandError = false
  async function loadCommands() {
    if (loadingCommands || state.commands.length) return
    loadingCommands = true
    try {
      const result = await request('/device/commands')
      if (!Array.isArray(result.commands) || !result.commands.length) throw new Error('命令目录为空')
      state.commands = result.commands.filter(item => !['!TEACH_ON', '!TEACH_DRAG'].includes(item.name))
      if (commandError) log('命令补全已恢复')
      commandError = false
    } catch (error) {
      if (!commandError) log('命令补全暂不可用：' + error.message, 'warning')
      commandError = true
    } finally {
      loadingCommands = false
    }
  }
  function updateStatus(status) {
    if (state.status.log_session_id && !sameDevice(state.status, status)) {
      commandConfirmation.clear()
    }
    if (dialog.value && !sameDevice(state.status, status)) {
      finishConfirm(false)
      log('设备连接已变化，已取消本次确认', 'warning')
    }
    const bridgeWasOffline = state.status.bridge_online === false
    state.status = status
    if (!bridgeWasOffline && status.bridge_online === false) deviceConnection.invalidatePorts()
    if (bridgeWasOffline && status.bridge_online === true) checkVisiblePorts()
    syncConnectionStatus(connection, status)
    const fault = activeFault(status)
    if (fault && fault.key !== lastFaultKey) {
      log(fault.title, status.requires_reconnect ? 'warning' : 'error')
      state.faultSnapshot = makeFaultSnapshot(edition, status, state.task, state.logs)
    }
    lastFaultKey = fault?.key || ''
  }
  const updates = createStatusUpdates({
    request,
    onStatus: updateStatus,
    onTask: (task) => { state.task = task },
    onHealth: (health) => {
      state.health = health
      // 首次打开页面时服务可能还在启动，随健康检查重试只读目录。
      if (commandError) void loadCommands()
    },
    onLogs: terminalLog.receive,
    onError: (message) => {
      if (!state.serviceOffline) {
        log(message, 'error')
        deviceConnection.invalidatePorts()
      }
      state.serviceOffline = true
    },
    onRecovered: () => {
      const wasOffline = state.serviceOffline
      if (wasOffline) log('后端服务连接已恢复')
      state.serviceOffline = false
      if (wasOffline) checkVisiblePorts()
    },
    onChannel: (value) => { state.statusChannel = value },
    getTask: () => state.task,
  })
  const refresh = updates.refresh
  async function perform(action) {
    if (state.busy) return
    state.busy = true
    try {
      const result = await action()
      if (result?.task_id) state.task = await request(`/tasks/${result.task_id}`)
      await refresh()
      return result
    } catch (error) {
      log(error.message, 'error')
      return null
    } finally {
      state.busy = false
    }
  }
  function confirm(title, message, action = '确认执行', checkLabel = '我已核对现场条件，可以执行', requiresCheck = true, { showDialog = false } = {}) {
    if (!showDialog) return Promise.resolve(true)
    if (dialog.value) return Promise.resolve(false)
    confirmed.value = !requiresCheck
    dialog.value = { title, message, action, checkLabel, requiresCheck }
    return new Promise((resolve) => { confirmResolve = resolve })
  }
  function finishConfirm(accepted) {
    dialog.value = null
    confirmResolve?.(accepted)
    confirmResolve = null
  }
  async function confirmCommand(title, message, action = '确认执行', checkLabel = '我已核对现场条件，可以执行') {
    if (commandConfirmation.active(state.status)) return true
    return confirm(title, message, action, checkLabel)
  }
  function markCommandConfirmed() {
    commandConfirmation.grant(state.status)
  }
  function touchCommandConfirmation() {
    commandConfirmation.touch(state.status)
  }
  const deviceConnection = createDeviceConnection({
    connection,
    getStatus: () => state.status,
    isBusy: () => state.busy,
    request,
    perform,
    applyStatus: updates.applyDeviceStatus,
    refreshStatus: updates.refreshDeviceStatus,
    confirm,
    resetLogs: updates.resetLogs,
  })
  const scan = deviceConnection.scan
  const connect = deviceConnection.toggle
  const autoReconnect = deviceConnection.autoReconnect
  let portTimer
  function checkVisiblePorts() {
    if (document.hidden || state.serviceOffline || controlBusy.value || dialog.value ||
        state.health.runtime === 'offline_preview') return
    void deviceConnection.checkPorts()
  }
  async function command(value, label = '设备操作') {
    const action = controlAction(value)
    if (action) return control(action)
    const before = state.status
    const issue = commandIssue(before, value)
    if (issue) {
      recordCommandAttempt(value)
      log(issue, 'warning')
      return
    }
    if (!ready.value) {
      recordCommandAttempt(value)
      log('设备当前不可发送命令', 'warning')
      return
    }
    const query = isQuery(value)
    const confirmationNeeded = needsCommandConfirmation(value)
    if (confirmationNeeded) {
      if (!await confirmCommand('确认' + label, commandPrompt(value))) return
      if (!ready.value || !sameDevice(before, state.status) || commandIssue(state.status, value)) {
        return log('设备状态已变化，已取消本次命令', 'warning')
      }
    }
    const result = await perform(() => request('/device/command', 'POST', { command: value, confirmed: !query }))
    if (result !== null && result !== undefined) {
      // 主控重启或整机零偏会立即切换串口会话，旧会话日志无法再补取；先保留发送记录。
      if (result.auto_reconnect && !state.logs.some(row => row.direction === 'tx' &&
        String(row.text).replace(/^T:\d+\s+/, '') === value)) log(value, 'tx')
      if (confirmationNeeded) markCommandConfirmed()
      else if (!query) touchCommandConfirmation()
      if (result.auto_reconnect) await autoReconnect()
    } else {
      recordCommandAttempt(value)
    }
    return result
  }
  async function control(value) {
    if (value === 'stop') {
      // 模拟任务只走调度接口，真实设备仍独立发送急停，不受其他请求阻塞。
      try {
        if (!state.status.simulation || state.health.runtime === 'offline_preview') {
          await request('/device/command', 'POST', { command: '!STOP', confirmed: true })
        } else if (state.status.active_task_id) {
          const result = await request(`/tasks/${state.status.active_task_id}/control`, 'POST', { command: 'stop' })
          log(result.message)
        }
        await refresh()
      } catch (error) { log(error.message, 'error') }
      return
    }
    if (controlBusy.value) return
    controlBusy.value = true
    try {
      const emergency = controls.value.emergency
      const identifier = emergency ? null : (state.status.active_task_id || null)
      if (value === 'resume') {
        const before = state.status
        if (!await confirm(emergency ? '解除急停' : '继续已暂停动作', emergency
          ? '请核对故障已处理、手已离开运动区且没有残留动作或队列。解除急停不等于重新开始程序；程序不会自动重放。'
          : '将继续当前暂停的动作或任务，请确认已松手且运动区域安全。')) return
        if (!sameDevice(before, state.status) || controls.value.emergency !== emergency ||
          (state.status.active_task_id || null) !== identifier) {
          throw new Error('设备状态已变化，本次未发送恢复指令，请重新核对')
        }
      }
      // HOME 等长请求占用普通操作入口时，暂停与恢复仍须独立提交。
      const deviceCommand = value === 'pause' ? '!PAUSE' : '!RESUME'
      const result = identifier
        ? await request(`/tasks/${identifier}/control`, 'POST', { command: value })
        : await request('/device/command', 'POST', { command: deviceCommand, confirmed: true })
      if (state.status.simulation) log(result.message)
      await refresh()
    } catch (error) { log(error.message, 'error') }
    finally { controlBusy.value = false }
  }
  async function exportLogs() {
    const content = terminalExportText(state.logs)
    const exportContent = content || '暂无日志'
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '')
    const filename = `日志-${stamp}.txt`
    if (state.health.runtime !== 'offline_preview') {
      try {
        const result = await request('/logs/export', 'POST', { filename, content: exportContent })
        showToast(`日志已导出\n${result.filename}`)
        return
      } catch (error) {
        log(`日志保存失败：${error.message}`, 'error')
        return
      }
    }
    const blob = new Blob([`\uFEFF${content}\n`], { type: 'text/plain;charset=utf-8' })
    const link = document.createElement('a')
    const url = URL.createObjectURL(blob)
    link.href = url
    link.download = filename
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    showToast(`日志已导出\n${filename}`)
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
    updates.start()
    scan()
    void loadCommands()
    document.addEventListener('visibilitychange', checkVisiblePorts)
    portTimer = setInterval(checkVisiblePorts, 5000)
  })
  onUnmounted(() => {
    clearInterval(portTimer)
    clearTimeout(toastTimer)
    document.removeEventListener('visibilitychange', checkVisiblePorts)
    updates.stop()
    finishConfirm(false)
  })
  return {
    state, connection, connectionControls, portIssue, dialog, toast, confirmed, controlBusy, controls, ready, canMove,
    robotName, statusChannelLabel, log, clearLogs, refresh,
    refreshDeviceStatus: updates.refreshDeviceStatus, perform, confirm, confirmCommand,
    markCommandConfirmed, touchCommandConfirmation, finishConfirm, recordCommandAttempt,
    scan, connect, command, control,
    exportLogs, exportFault,
  }
}
