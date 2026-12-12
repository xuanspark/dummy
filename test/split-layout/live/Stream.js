// 仅在开启实机跟随后创建只读连接。
function subscribe(receive) {
  let socket, retry, watchdog, expiry
  let stopped = false
  function reset() {
    clearTimeout(watchdog)
    clearTimeout(expiry)
    clearTimeout(retry)
    if (socket) {
      socket.onmessage = socket.onclose = socket.onerror = null
      socket.close()
    }
  }
  function reconnect() {
    reset()
    if (stopped) return
    receive(null)
    retry = setTimeout(connect, 2000)
  }
  function connect() {
    socket = new WebSocket('ws://127.0.0.1:8136/ws/status')
    watchdog = setTimeout(reconnect, 3000)
    socket.onclose = socket.onerror = reconnect
    socket.onmessage = event => {
      let packet
      try { packet = JSON.parse(event.data) } catch { return }
      if (packet?.type !== 'status') return
      clearTimeout(watchdog)
      watchdog = setTimeout(reconnect, 3000)
      const ttl = receive(packet.robot, packet.logs)
      if (ttl === null) return
      clearTimeout(expiry)
      if (ttl > 0) expiry = setTimeout(() => receive(null), ttl)
    }
  }
  connect()
  return () => {
    stopped = true
    reset()
  }
}

if (!document.getElementById('app')) {
  const second = new URLSearchParams(location.search).get('board') === '2' || location.port === '8130'
  location.replace(second ? '../board2/index.html?live=1' : '../index.html?live=1')
}
