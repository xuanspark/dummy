import { readLogs, readStatus, readTask } from './api.js'

// 离线版本使用本地状态刷新，不创建网络请求或WebSocket连接。
export function createStatusUpdates(options) {
  let timer
  let cursor = 0
  function refresh() {
    const status = readStatus()
    options.onStatus(status)
    const identifier = status.active_task_id || options.getTask()?.id
    if (identifier) options.onTask(readTask(identifier))
    options.onHealth({ ok: true, runtime: 'offline_preview' })
    const entries = readLogs(cursor)
    if (entries.length) {
      options.onLogs(entries, { sessionId: 'offline-preview' })
      cursor = entries.at(-1).seq
    }
  }
  return {
    refresh,
    refreshDeviceStatus() { refresh(); return Promise.resolve(readStatus()) },
    applyDeviceStatus: options.onStatus,
    resetLogs() { cursor = 0 },
    start() { options.onChannel('live'); refresh(); timer = setInterval(refresh, 100) },
    stop() { clearInterval(timer) },
  }
}
