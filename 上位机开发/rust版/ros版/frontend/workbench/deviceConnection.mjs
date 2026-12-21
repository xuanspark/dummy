function setTarget(connection, target) {
  connection.ports = target ? [target] : []
  connection.port = target?.device ?? ''
}

// 状态可能晚于扫描返回，只允许切换到本次实际识别到的设备。
export function syncConnectionStatus(connection, status) {
  if (status.simulation || !(status.connected || status.port_open)) return
  if (typeof status.port === 'string' && status.port.trim() && status.port !== connection.port) {
    if (!connection.scanned) connection.port = status.port
    else {
      const active = connection.detectedPorts.find(item => item.device === status.port)
      if (active || connection.port) setTarget(connection, active)
    }
  }
  if (Number.isSafeInteger(status.baudrate) && status.baudrate > 0) connection.baudrate = status.baudrate
}

export function connectionPolicy(status, connection, busy = false) {
  const attached = !status.simulation && Boolean(status.connected || status.port_open)
  const pending = Boolean(connection.phase)
  const selectedPort = status.bridge_online !== false && !connection.scanFailed &&
    connection.ports.some(item => item.device === connection.port && item.available !== false)
  return {
    attached,
    canEdit: !busy && !pending && !attached,
    canScan: !busy && !pending && !status.simulation,
    canToggle: !busy && !pending && !status.simulation && (attached || selectedPort),
    label: connection.phase === 'connecting' ? '连接中…'
      : connection.phase === 'disconnecting' ? '断开中…'
        : attached ? '断开连接' : '连接设备',
  }
}

function isIdentifiedPort(item) {
  if (typeof item?.device !== 'string' || !item.device.trim() || item.available === false) return false
  if (item.configured || item.identified) return true
  const description = typeof item?.description === 'string' ? item.description.trim().toLowerCase() : ''
  const hasDescription = Boolean(description && description !== 'n/a')
  const hasIdentity = ['vid', 'pid', 'serial_number', 'manufacturer', 'product', 'location', 'hwid']
    .some(key => {
      const value = item?.[key]
      const normalized = value === null || value === undefined ? '' : String(value).trim().toLowerCase()
      return Boolean(normalized && normalized !== 'n/a')
    })
  return hasDescription || hasIdentity || /\/dev\/tty(?:USB|ACM)\d+$/i.test(item.device)
}

function portPriority(item) {
  if (item.configured) return 0
  if (/\bREF\b/i.test([item.product, item.description].join(' '))) return 1
  if (item.vid != null || /\/dev\/tty(?:USB|ACM)\d+$/i.test(item.device) ||
      /\bUSB\b/i.test([item.description, item.hwid].join(' '))) return 2
  return 3
}

function selectPort(candidates, status, previous) {
  if (!status.simulation && (status.connected || status.port_open) && status.port) {
    return candidates.find(item => item.device === status.port)
  }
  // 同类设备优先保留上次选择，避免枚举顺序变化时跳到另一台设备。
  return candidates.sort((a, b) =>
    portPriority(a) - portPriority(b) ||
    Number(b.device === previous) - Number(a.device === previous) ||
    a.device.localeCompare(b.device, 'en', { numeric: true })
  )[0]
}

export function createDeviceConnection({ connection, getStatus, isBusy, request, perform, applyStatus, refreshStatus, confirm, resetLogs }) {
  let revision = 0
  let checking = false

  function invalidatePorts() {
    revision++
    connection.detectedPorts = []
    connection.scanned = false
    connection.scanFailed = false
    setTarget(connection, null)
  }

  function applyPorts(result) {
    const candidates = Array.isArray(result.ports) ? result.ports.filter(isIdentifiedPort) : []
    const target = selectPort(candidates, getStatus(), connection.port)
    connection.detectedPorts = candidates
    setTarget(connection, target)
    connection.scanned = true
    connection.scanFailed = false
    return { message: target ? '识别到 1 个端口' : '未识别到端口' }
  }

  function idle() {
    const status = getStatus()
    return !isBusy() && !connection.phase && !connection.scanning &&
      !status.simulation && status.bridge_online !== false &&
      (!connection.scanned || (!status.connected && !status.port_open))
  }

  // 仅枚举端口，不占用操作按钮；手动刷新或连接后丢弃迟到的扫描结果。
  async function checkPorts() {
    if (checking || !idle()) return
    const current = revision
    checking = true
    try {
      const result = await request('/device/ports')
      if (current === revision && idle()) applyPorts(result)
    } catch {
      if (current === revision && idle()) connection.scanFailed = true
    } finally {
      checking = false
    }
  }

  async function scan() {
    if (isBusy() || connection.phase || connection.scanning) return
    const current = ++revision
    return perform(async () => {
      connection.scanning = true
      try {
        const result = await request('/device/ports')
        if (current === revision) return applyPorts(result)
      } catch (error) {
        if (current !== revision) return
        connection.scanFailed = true
        throw error
      } finally {
        connection.scanning = false
      }
    })
  }

  async function autoReconnect() {
    if (isBusy() || connection.phase) return
    const status = getStatus()
    const previousPort = typeof status.port === 'string' && status.port.trim()
      ? status.port
      : connection.port
    const previousBaudrate = Number(status.baudrate || connection.baudrate)
    const current = ++revision
    return perform(async () => {
      connection.phase = 'reconnecting'
      try {
        await request('/device/disconnect', 'POST')
        applyStatus({
          ...getStatus(),
          connected: false,
          port_open: false,
          hand_reference: false,
          status_age_ms: null,
        })
        setTarget(connection, null)
        let target = null
        for (let attempt = 0; attempt < 12; attempt += 1) {
          const result = await request('/device/ports')
          const candidates = Array.isArray(result.ports)
            ? result.ports.filter(isIdentifiedPort)
            : []
          connection.detectedPorts = candidates
          connection.scanned = true
          connection.scanFailed = false
          target = candidates.find(item => item.device === previousPort) ||
            selectPort(candidates, getStatus(), previousPort)
          if (target) {
            setTarget(connection, target)
            break
          }
          if (attempt < 11) await new Promise(resolve => setTimeout(resolve, 500))
        }
        if (current !== revision) throw new Error('自动重连已取消')
        if (!target) throw new Error('自动重连未识别到设备端口')
        const baudrate = Number.isSafeInteger(previousBaudrate) && previousBaudrate > 0
          ? previousBaudrate
          : 115200
        const result = await request('/device/connect', 'POST', {
          port: target.device,
          baudrate,
        })
        if (result.status) applyStatus({ ...getStatus(), ...result.status })
        await refreshStatus()
        return result
      } finally {
        connection.phase = ''
      }
    })
  }

  async function toggle() {
    if (isBusy() || connection.phase) return
    revision++
    let status = getStatus()
    let disconnecting = connectionPolicy(status, connection).attached
    if (disconnecting && !status.connected) {
      const accepted = status.requires_reconnect
        ? await confirm('断开重启前的连接', '断开后请刷新端口，重新连接并核验主控、节点和标定状态。')
        : await confirm('断开异常连接', '当前设备状态已过期。断开串口不会证明机械臂已经停止，请先在现场核对状态，再重新连接。')
      if (!accepted) return
      // 确认窗口打开期间设备状态可能变化，重新判断当前操作。
      if (isBusy() || connection.phase) return
      status = getStatus()
      disconnecting = connectionPolicy(status, connection).attached
      if (!disconnecting) return
    }
    return perform(async () => {
      const port = connection.port.trim()
      if (!disconnecting && !port) throw new Error('请选择已识别的设备端口，也可以点击刷新串口')
      const baudrate = Number(connection.baudrate)
      if (!disconnecting && (!Number.isSafeInteger(baudrate) || baudrate <= 0)) {
        throw new Error('波特率请输入大于0的整数')
      }
      connection.phase = disconnecting ? 'disconnecting' : 'connecting'
      try {
        const result = await request(`/device/${disconnecting ? 'disconnect' : 'connect'}`, 'POST', disconnecting ? undefined : {
          port, baudrate,
        })
        // 操作应答立即更新按钮；不能等待下一条WebSocket推送才允许重连。
        if (disconnecting) {
          applyStatus({ ...getStatus(), connected: false, port_open: false, hand_reference: false, status_age_ms: null })
        } else if (result.status) {
          applyStatus({ ...getStatus(), ...result.status })
        }
        resetLogs()
        // 连接变更后主动回读一次，推送正常也不能省略此步骤。
        await refreshStatus()
        return result
      } catch (error) {
        // 请求可能已被设备执行，查询实际连接状态后再允许用户重试，不自动重发。
        try { await refreshStatus() } catch { /* 保留原始操作错误。 */ }
        throw error
      } finally {
        connection.phase = ''
      }
    })
  }

  return { scan, toggle, autoReconnect, checkPorts, invalidatePorts }
}
