import { createStatusChannel } from './statusChannel.mjs'

const terminalStates = new Set(['succeeded', 'failed', 'stopped', 'canceled', 'interrupted'])

// 推送负责状态和活动任务；HTTP只补健康信息、增量日志及退出活动状态的任务终态。
export function createStatusUpdates({
  request,
  onStatus,
  onTask,
  onHealth,
  onLogs,
  onError,
  onRecovered,
  onChannel,
  getTask,
  now = Date.now,
  setTimer = globalThis.setTimeout,
  clearTimer = globalThis.clearTimeout,
  ...channelOptions
}) {
  let stopped = true
  let refreshing = false
  let timer
  let freshnessTimer
  let revision = 0
  let status = {}
  let health = {}
  let nextHealth = 0
  let cursor = 0
  let previousChannel = 'stopped'

  function acceptStatus(value) {
    clearTimer(freshnessTimer)
    status = value
    onStatus(value)
    if (value.connected) {
      // HTTP兜底请求本身也可能挂起，过期的在线状态不能无限沿用。
      freshnessTimer = setTimer(() => {
        if (!stopped) {
          status = { ...status, connected: false }
          onStatus(status)
        }
      }, 3000)
    }
  }

  const channel = createStatusChannel({
    ...channelOptions,
    setTimer,
    clearTimer,
    onState(value) {
      revision++
      if (value === 'reconnecting' && previousChannel === 'live' && !stopped) {
        // 状态推送中断时撤销旧在线反馈，等HTTP或新推送恢复，不能沿用旧状态放行动作。
        acceptStatus({ ...status, connected: false })
      }
      previousChannel = value
      onChannel(value)
    },
    onPacket(packet) {
      revision++
      if (packet.task) onTask(packet.task)
      acceptStatus(packet.robot)
      onRecovered()
    },
  })

  async function refresh() {
    if (stopped || refreshing) return
    refreshing = true
    let failed = false
    try {
      if (!channel.isLive()) {
        const requestedRevision = revision
        try {
          const value = await request('/status')
          if (stopped) return
          if (requestedRevision === revision && !channel.isLive()) acceptStatus(value)
        } catch (error) {
          if (stopped) return
          if (requestedRevision === revision && !channel.isLive()) {
            acceptStatus({ ...status, connected: false })
            onError(`服务连接失败：${error.message}`)
            failed = true
          }
        }
      }
      if (stopped) return
      if (now() >= nextHealth) {
        try {
          const value = await request('/health')
          if (stopped) return
          health = value
          nextHealth = now() + 10000
          onHealth(value)
        } catch (error) {
          if (stopped) return
          nextHealth = now() + 10000
          onError(`服务连接失败：健康检查失败，${error.message}`)
          failed = true
        }
      }
      const task = getTask()
      const identifier = status.active_task_id || task?.id
      const needsFinalTask = task && !status.active_task_id && !terminalStates.has(task.state)
      if (identifier && (!channel.isLive() || needsFinalTask)) {
        const requestedTask = getTask()
        try {
          const value = await request(`/tasks/${identifier}`)
          if (stopped) return
          // 慢HTTP响应不能覆盖期间收到的任务进度或急停反馈。
          if (getTask() === requestedTask &&
              (status.active_task_id || getTask()?.id) === identifier) onTask(value)
        } catch (error) {
          if (stopped) return
          if (getTask() === requestedTask) {
            onError(`服务连接失败：任务读取失败，${error.message}`)
            failed = true
          }
        }
      }
      if (!stopped && status.connected && !status.simulation && health.runtime && health.runtime !== 'local_simulation') {
        try {
          const result = await request(`/device/logs?after=${cursor}`)
          if (stopped) return
          if (result.cursor < cursor) cursor = 0
          else {
            cursor = result.cursor
            onLogs(result.entries)
          }
        } catch (error) {
          if (stopped) return
          onError(`服务连接失败：日志读取失败，${error.message}`)
          failed = true
        }
      }
      if (!stopped && !failed) onRecovered()
    } finally {
      refreshing = false
    }
  }

  async function tick() {
    try { await refresh() } finally {
      if (!stopped) timer = setTimer(tick, 1000)
    }
  }

  return {
    refresh,
    applyDeviceStatus(value) {
      if (stopped) return
      revision++
      acceptStatus(value)
    },
    async refreshDeviceStatus() {
      const requestedRevision = revision
      const value = await request('/status')
      if (!stopped && requestedRevision === revision) {
        revision++
        acceptStatus(value)
      }
      return value
    },
    resetLogs() { cursor = 0 },
    start() {
      if (!stopped) return
      stopped = false
      channel.start()
      void tick()
    },
    stop() {
      stopped = true
      revision++
      clearTimer(timer)
      clearTimer(freshnessTimer)
      channel.stop()
    },
  }
}
