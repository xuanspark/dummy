// 两版页面共用的只读状态通道；重连不会发送设备控制命令。
export const channelNames = {
  connecting: 'WebSocket连接中',
  live: 'WebSocket已连接',
  reconnecting: 'HTTP兜底 · WebSocket重连中',
  polling: 'HTTP轮询',
  stopped: '状态订阅已停止',
}

export function channelLabel(value) {
  return channelNames[value] || '状态通道未知'
}

export function createStatusChannel({
  onPacket,
  onState = () => {},
  location = globalThis.location,
  WebSocketClass = globalThis.WebSocket,
  setTimer = globalThis.setTimeout,
  clearTimer = globalThis.clearTimeout,
}) {
  let socket = null
  let reconnectTimer
  let watchdogTimer
  let started = false
  let live = false
  let retries = 0

  function clearWatchdog() {
    clearTimer(watchdogTimer)
    watchdogTimer = undefined
  }

  function detach() {
    clearWatchdog()
    if (!socket) return
    const previous = socket
    socket = null
    previous.onopen = null
    previous.onmessage = null
    previous.onerror = null
    previous.onclose = null
    previous.close()
  }

  function reconnect() {
    if (!started) return
    live = false
    detach()
    onState('reconnecting')
    if (reconnectTimer !== undefined) return
    const delay = Math.min(1000 * 2 ** Math.min(retries++, 4), 15000)
    reconnectTimer = setTimer(() => {
      reconnectTimer = undefined
      connect()
    }, delay)
  }

  function armWatchdog() {
    clearWatchdog()
    // TCP未断开但服务器不再推送时，同样启用HTTP兜底。
    watchdogTimer = setTimer(reconnect, 3000)
  }

  function connect() {
    if (!started) return
    try {
      const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
      const current = new WebSocketClass(`${protocol}//${location.host}/ws/status`)
      socket = current
      armWatchdog()
      current.onopen = () => {
        if (current === socket && started) armWatchdog()
      }
      current.onmessage = (event) => {
        if (current !== socket || !started) return
        let packet
        try { packet = JSON.parse(event.data) } catch { return }
        if (packet?.type !== 'status' || !packet.robot || typeof packet.robot !== 'object' ||
            Array.isArray(packet.robot) || typeof packet.robot.connected !== 'boolean' ||
            (packet.task != null && (typeof packet.task !== 'object' || Array.isArray(packet.task)))) return
        const wasLive = live
        live = true
        retries = 0
        armWatchdog()
        if (!wasLive) onState('live')
        onPacket(packet)
      }
      current.onerror = () => { if (current === socket) reconnect() }
      current.onclose = () => { if (current === socket) reconnect() }
    } catch {
      reconnect()
    }
  }

  return {
    isLive: () => live,
    start() {
      if (started) return
      started = true
      if (!WebSocketClass || !location?.host) {
        onState('polling')
        return
      }
      onState('connecting')
      connect()
    },
    stop() {
      started = false
      live = false
      clearTimer(reconnectTimer)
      reconnectTimer = undefined
      detach()
      onState('stopped')
    },
  }
}
