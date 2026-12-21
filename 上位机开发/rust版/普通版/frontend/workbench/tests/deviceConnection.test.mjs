import assert from 'node:assert/strict'
import test from 'node:test'
import { connectionPolicy, createDeviceConnection, syncConnectionStatus } from '../deviceConnection.mjs'

function deferred() {
  let resolve
  const promise = new Promise(yes => { resolve = yes })
  return { promise, resolve }
}

function harness(port = 'COM3', options = {}) {
  const connection = { port: '', baudrate: 115200, ports: [], phase: '', scanning: false, scanned: false }
  const result = { status: { connected: true, port_open: true, simulation: false, port, baudrate: 57600 }, busy: false, errors: [] }
  let device = { ...result.status }
  const calls = []
  const applyStatus = value => {
    result.status = value
    syncConnectionStatus(connection, value)
  }
  const request = async (path, method, body) => {
    calls.push({ path, method, body })
    if (options.request) {
      const custom = await options.request(path, method, body)
      if (custom !== undefined) return custom
    }
    if (path === '/status') return { ...device }
    if (path === '/device/ports') return { ports: [] }
    if (path === '/device/disconnect') {
      device = { ...device, connected: false, port_open: false }
      return { message: '串口已断开' }
    }
    if (path === '/device/connect') {
      device = { ...device, connected: true, port_open: true, ...body }
      return { message: '串口连接成功', status: { ...device } }
    }
    throw new Error(`未配置的请求：${path}`)
  }
  const actions = createDeviceConnection({
    connection,
    getStatus: () => result.status,
    isBusy: () => result.busy,
    request,
    applyStatus,
    refreshStatus: async () => applyStatus(await request('/status')),
    resetLogs: () => {},
    confirm: options.confirm || (async () => true),
    async perform(action) {
      if (result.busy) return
      result.busy = true
      try { return await action() }
      catch (error) { result.errors.push(error.message); return null }
      finally { result.busy = false }
    },
  })
  return { connection, result, calls, applyStatus, ...actions }
}

test('旧版 ROS 返回多个设备时仅显示 REF 端口，连接提交完整路径', async () => {
  const target = { device: '/dev/ttyACM0', description: 'REF 1.1 CDC Interface' }
  const ports = [
    { device: '/dev/ttyS0', description: 'n/a' },
    { device: '/dev/ttyUSB0', description: 'USB Serial' },
    target,
  ]
  const h = harness('/dev/ttyUSB0', {
    request: path => path === '/device/ports' ? { ports, hidden_count: 32 } : undefined,
  })
  h.applyStatus({ ...h.result.status, connected: false, port_open: false })
  const result = await h.scan()
  assert.equal(result.message, '识别到 1 个端口')
  assert.deepEqual(h.connection.ports, [target])
  await h.toggle()
  assert.equal(h.calls.find(row => row.path === '/device/connect').body.port, target.device)
})

test('普通版优先在场的配置端口，拔除后只保留 USB 设备，空扫描禁用连接', async () => {
  const configured = { device: 'COM9', configured: true, available: true }
  const usb = { device: 'COM3', vid: 0x1209 }
  const ports = [{ device: 'COM1', description: 'Communications Port' }, usb, configured]
  const h = harness('COM1', {
    request: path => path === '/device/ports' ? { ports } : undefined,
  })
  h.applyStatus({ ...h.result.status, connected: false, port_open: false })
  await h.scan()
  assert.deepEqual(h.connection.ports, [configured])
  configured.available = false
  await h.scan()
  assert.deepEqual(h.connection.ports, [usb])
  ports.splice(0, 2)
  const result = await h.scan()
  assert.equal(result.message, '未识别到端口')
  assert.deepEqual(h.connection.ports, [])
  assert.equal(h.connection.port, '')
  assert.equal(connectionPolicy(h.result.status, h.connection).canToggle, false)
})

test('刷新保留实际连接的端口，不切换到其他配置设备', async () => {
  const active = { device: 'COM7', description: 'USB Serial' }
  const ports = [{ device: 'COM3', configured: true }, active]
  const h = harness('COM7', {
    request: path => path === '/device/ports' ? { ports } : undefined,
  })
  await h.scan()
  assert.deepEqual(h.connection.ports, [active])
  assert.equal(h.connection.port, active.device)
})

test('已连接状态晚于扫描到达时，只展示扫描中存在的实际端口', async () => {
  const active = { device: 'COM7', description: 'USB Serial' }
  const ports = [{ device: 'COM3', configured: true }, active]
  const h = harness('COM7', {
    request: path => path === '/device/ports' ? { ports } : undefined,
  })
  h.applyStatus({ connected: false, port_open: false })
  await h.scan()
  assert.equal(h.connection.port, 'COM3')
  h.applyStatus({ connected: true, port: 'COM7' })
  assert.deepEqual(h.connection.ports, [active])
  assert.equal(h.connection.port, 'COM7')
  h.applyStatus({ connected: true, port: 'COM8' })
  assert.deepEqual(h.connection.ports, [])
  assert.equal(h.connection.port, '')
})

test('空扫描清除旧端口，普通版和ROS版均需重新选择已识别端口后重连', async () => {
  for (const port of ['COM3', '/dev/pts/7']) {
    const h = harness(port)
    h.applyStatus(h.result.status)
    await h.scan()
    assert.equal(h.connection.port, '')
    assert.equal(h.connection.baudrate, 57600)
    await h.toggle()
    assert.equal(h.result.status.port_open, false)
    assert.equal(h.connection.port, '')
    assert.equal(connectionPolicy(h.result.status, h.connection).label, '连接设备')
    assert.equal(connectionPolicy(h.result.status, h.connection).canToggle, false)
    h.connection.ports = [{ device: port, description: '设备串口', identified: true, available: true }]
    h.connection.port = port
    await h.toggle()
    assert.equal(h.result.status.connected, true)
    assert.deepEqual(h.calls.find(row => row.path === '/device/connect').body, { port, baudrate: 57600 })
    assert.equal(h.calls.filter(row => row.path === '/status').length, 2)
  }
})

test('连接失败后解除忙状态，保留参数，下一次点击可成功连接', async () => {
  let failed = false
  const h = harness('COM3', {
    request(path) {
      if (path === '/device/connect' && !failed) {
        failed = true
        throw new Error('串口暂时被占用')
      }
    },
  })
  h.applyStatus(h.result.status)
  await h.toggle()
  await h.toggle()
  assert.deepEqual(h.result.errors, ['串口暂时被占用'])
  assert.equal(h.connection.phase, '')
  assert.equal(h.result.busy, false)
  h.connection.ports = [{ device: 'COM3', description: '设备串口', identified: true, available: true }]
  h.connection.port = 'COM3'
  assert.equal(connectionPolicy(h.result.status, h.connection).canToggle, true)
  await h.toggle()
  assert.equal(h.result.status.connected, true)
})

test('刷新失败保留输入，成功但无串口则清空端口并允许下次刷新', async () => {
  let failed = false
  const h = harness('COM3', {
    request(path) {
      if (path === '/device/ports' && !failed) {
        failed = true
        throw new Error('扫描失败')
      }
    },
  })
  h.connection.port = '/dev/pts/8'
  await h.scan()
  assert.equal(h.connection.scanning, false)
  assert.equal(h.result.busy, false)
  assert.equal(h.connection.port, '/dev/pts/8')
  assert.equal(h.connection.scanned, false)
  await h.scan()
  assert.equal(h.connection.port, '')
  assert.equal(h.connection.scanned, true)
  assert.equal(h.calls.filter(row => row.path === '/device/ports').length, 2)
})

test('空扫描后旧状态推送不恢复端口，重新发现串口后恢复选择', async () => {
  let ports = []
  const h = harness('COM3', {
    request: path => path === '/device/ports' ? { ports } : undefined,
  })
  h.applyStatus(h.result.status)
  await h.scan()
  h.applyStatus({ ...h.result.status, connected: false, port_open: true, port: 'COM3' })
  assert.equal(h.connection.port, '')
  assert.equal(connectionPolicy(h.result.status, h.connection).attached, true)
  assert.equal(connectionPolicy(h.result.status, h.connection).canToggle, true)
  ports = [{ device: 'COM3', description: '设备串口' }]
  await h.scan()
  assert.equal(h.connection.port, 'COM3')
})

test('断开处理中显示明确状态并拒绝重复点击，不提交竞争连接请求', async () => {
  const pending = deferred()
  const h = harness('COM3', { request: path => path === '/device/disconnect' ? pending.promise : undefined })
  h.applyStatus(h.result.status)
  const first = h.toggle()
  assert.equal(connectionPolicy(h.result.status, h.connection).label, '断开中…')
  assert.equal(connectionPolicy(h.result.status, h.connection).canToggle, false)
  await h.toggle()
  assert.equal(h.calls.filter(row => row.path === '/device/disconnect').length, 1)
  pending.resolve({ message: '已断开' })
  await first
  assert.equal(h.connection.phase, '')
})

test('异常连接确认期间连接已释放，不把旧的断开确认变成新连接', async () => {
  const pending = deferred()
  const h = harness('COM3', { confirm: () => pending.promise })
  h.applyStatus({ ...h.result.status, connected: false })
  const action = h.toggle()
  h.applyStatus({ ...h.result.status, connected: false, port_open: false })
  pending.resolve(true)
  await action
  assert.equal(h.calls.length, 0)
})

test('断开状态的新反馈不覆盖用户刚选择的另一个端口', () => {
  const h = harness('COM3')
  h.connection.port = 'COM9'
  h.connection.baudrate = 38400
  h.applyStatus({ ...h.result.status, connected: false, port_open: false })
  assert.equal(h.connection.port, 'COM9')
  assert.equal(h.connection.baudrate, 38400)
  assert.equal(connectionPolicy(h.result.status, h.connection).canEdit, true)
})

test('已识别端口使用非预设波特率按整数原样提交，并接受设备回读', async () => {
  const h = harness('COM3')
  h.applyStatus({ ...h.result.status, connected: false, port_open: false })
  h.connection.ports = [{ device: 'COM3', description: '设备串口', identified: true, available: true }]
  h.connection.port = 'COM3'
  h.connection.baudrate = '250000'
  await h.toggle()
  assert.deepEqual(h.calls.find(row => row.path === '/device/connect').body, { port: 'COM3', baudrate: 250000 })
  assert.equal(h.connection.baudrate, 250000)
})

test('非法波特率不会提交连接请求，仍可修改后重试', async () => {
  const h = harness('COM3')
  h.applyStatus({ ...h.result.status, connected: false, port_open: false })
  h.connection.port = 'COM3'
  for (const value of ['', '0', '-1', 'abc', '9600.5', '9007199254740992']) {
    h.connection.baudrate = value
    await h.toggle()
    assert.equal(h.calls.filter(row => row.path === '/device/connect').length, 0)
    assert.equal(h.result.errors.at(-1), '波特率请输入大于0的整数')
    assert.equal(h.connection.phase, '')
  }
  h.connection.baudrate = '9600'
  await h.toggle()
  assert.equal(h.result.status.connected, true)
})

test('主控重启和整机零偏会自动断开、重扫端口、重连并回读状态', async () => {
  const target = { device: 'COM3', description: 'REF 1.1 CDC Interface', identified: true, available: true }
  const h = harness('COM3', {
    request: path => path === '/device/ports' ? { ports: [target] } : undefined,
  })
  h.applyStatus({ ...h.result.status, connected: false, port_open: true, requires_reconnect: true, port: 'COM3' })
  const result = await h.autoReconnect()
  assert.equal(result.message, '串口连接成功')
  assert.deepEqual(h.calls.map(row => row.path), [
    '/device/disconnect', '/device/ports', '/device/connect', '/status',
  ])
  assert.deepEqual(h.calls.find(row => row.path === '/device/connect').body, {
    port: 'COM3', baudrate: 57600,
  })
  assert.equal(h.result.status.connected, true)
  assert.equal(h.result.status.port_open, true)
  assert.equal(h.connection.phase, '')
})
