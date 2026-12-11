import assert from 'node:assert/strict'
import test from 'node:test'
import { createStatusChannel } from '../statusChannel.mjs'
import { createStatusUpdates } from '../statusUpdates.mjs'
import { controlState, robotStateName } from '../controls.mjs'

const normal = { connected: true, simulation: true, state: 'NORMAL', fault: 'none', active_task_id: null }
const flush = async () => { for (let index = 0; index < 20; index++) await Promise.resolve() }

function createClock() {
  let time = 0
  let sequence = 0
  const pending = new Map()
  return {
    now: () => time,
    setTimer(callback, delay) {
      const id = ++sequence
      pending.set(id, { callback, at: time + delay })
      return id
    },
    clearTimer(id) { pending.delete(id) },
    count: () => pending.size,
    async advance(duration) {
      const target = time + duration
      for (;;) {
        const next = [...pending.entries()].filter(([, row]) => row.at <= target)
          .sort((left, right) => left[1].at - right[1].at)[0]
        if (!next) break
        time = next[1].at
        pending.delete(next[0])
        next[1].callback()
        await flush()
      }
      time = target
      await flush()
    },
  }
}

function createSockets() {
  const sockets = []
  class FakeSocket {
    constructor(url) { this.url = url; sockets.push(this) }
    close() { this.closed = true }
    open() { this.onopen?.() }
    packet(robot = normal, task = null, extra = {}) {
      this.onmessage?.({ data: JSON.stringify({ type: 'status', robot, task, ...extra }) })
    }
    fail() { this.onerror?.(); this.onclose?.() }
  }
  return { sockets, WebSocketClass: FakeSocket }
}

function deferred() {
  let resolve
  let reject
  const promise = new Promise((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}

function harness(options = {}) {
  const clock = createClock()
  const transport = createSockets()
  const calls = []
  const result = { status: {}, task: null, health: {}, errors: [], logs: [], channels: [] }
  const updates = createStatusUpdates({
    ...clock,
    ...transport,
    location: { protocol: 'http:', host: '127.0.0.1:8017' },
    request: async (path) => {
      calls.push(path)
      const custom = options.request?.(path)
      if (custom !== undefined) return custom
      if (path === '/status') return { ...normal }
      if (path === '/health') return { runtime: 'local_simulation' }
      if (path.startsWith('/device/logs')) return { cursor: 1, entries: [] }
      throw new Error(`未配置测试响应：${path}`)
    },
    onStatus: (status) => { result.status = status },
    onTask: (task) => { result.task = task },
    onHealth: (health) => { result.health = health },
    onLogs: (entries) => { result.logs.push(...entries) },
    onError: (error) => { result.errors.push(error) },
    onRecovered: () => {},
    onChannel: (value) => { result.channels.push(value) },
    getTask: () => result.task,
    ...options.channelOptions,
  })
  return { ...clock, ...transport, updates, calls, result }
}

test('连接操作应答立即同步状态，未完成的旧HTTP查询不能覆盖断开结果', async () => {
  const pending = deferred()
  const h = harness({ request: path => path === '/status' ? pending.promise : undefined })
  h.updates.start()
  await flush()
  h.updates.applyDeviceStatus({ ...normal, connected: false, port_open: false, port: 'COM3' })
  pending.resolve({ ...normal, connected: true, port_open: true })
  await flush()
  assert.equal(h.result.status.connected, false)
  assert.equal(h.result.status.port_open, false)
  h.updates.stop()
})

test('连接变更主动回读状态，慢回读不会覆盖期间收到的新推送', async () => {
  let next
  const h = harness({ request: path => path === '/status' ? next?.promise : undefined })
  h.updates.start()
  await flush()
  h.sockets[0].open()
  h.sockets[0].packet({ ...normal, connected: true, port_open: true, port: 'COM3' })
  next = deferred()
  const refresh = h.updates.refreshDeviceStatus()
  h.sockets[0].packet({ ...normal, connected: false, port_open: false, port: 'COM3' })
  next.resolve({ ...normal, connected: true, port_open: true, port: 'COM3' })
  await refresh
  assert.equal(h.result.status.connected, false)
  assert.equal(h.calls.filter(path => path === '/status').length, 2)
  h.updates.stop()
})

test('普通版与ROS版使用同源地址，HTTPS使用加密WebSocket，收到有效消息才算在线', () => {
  for (const [protocol, host, scheme] of [
    ['http:', '127.0.0.1:8017', 'ws:'], ['http:', '192.168.2.5:8016', 'ws:'],
    ['https:', 'robot.example', 'wss:'],
  ]) {
    const transport = createSockets()
    const clock = createClock()
    const packets = []
    const channel = createStatusChannel({ ...transport, ...clock, location: { protocol, host }, onPacket: packet => packets.push(packet) })
    channel.start()
    channel.start()
    assert.equal(transport.sockets.length, 1)
    const socket = transport.sockets[0]
    assert.equal(socket.url, `${scheme}//${host}/ws/status`)
    socket.open()
    assert.equal(channel.isLive(), false)
    socket.onmessage({ data: 'not-json' })
    socket.onmessage({ data: JSON.stringify({ type: 'status', robot: {} }) })
    socket.onmessage({ data: JSON.stringify({ type: 'status', robot: normal, task: [] }) })
    assert.equal(channel.isLive(), false)
    socket.packet()
    assert.equal(channel.isLive(), true)
    assert.equal(packets.length, 1)
    channel.stop()
    assert.equal(socket.closed, true)
    assert.equal(clock.count(), 0)
  }
})

test('持续推送时不再周期查询状态和活动任务，健康检查降为十秒', async () => {
  const h = harness()
  h.updates.start()
  await flush()
  const socket = h.sockets[0]
  socket.packet({ ...normal, active_task_id: 'a' }, { id: 'a', state: 'running' })
  for (let index = 0; index < 24; index++) {
    await h.advance(500)
    socket.packet({ ...normal, active_task_id: 'a' }, { id: 'a', state: 'running', progress: index })
  }
  assert.equal(h.calls.filter(path => path === '/status').length, 1)
  assert.equal(h.calls.filter(path => path.startsWith('/tasks/')).length, 0)
  assert.equal(h.calls.filter(path => path === '/health').length, 2)
  assert.equal(h.result.task.progress, 23)
  h.updates.stop()
})

test('先前HTTP状态响应迟到，不能覆盖新收到的急停及节点故障', async () => {
  const pending = deferred()
  const h = harness({ request: path => path === '/status' ? pending.promise : undefined })
  h.updates.start()
  h.sockets[0].packet({ ...normal, state: 'EMERGENCY_STOP', fault: 'node_safety_latched' })
  pending.resolve(normal)
  await flush()
  assert.equal(h.result.status.state, 'EMERGENCY_STOP')
  assert.equal(h.result.status.fault, 'node_safety_latched')
  assert.equal(robotStateName(h.result.status), '急停锁定')
  assert.equal(controlState(h.result.status).paused, false)
  h.updates.stop()
})

test('断线立即撤销旧在线反馈，HTTP兜底后自动重连，旧连接消息不再生效', async () => {
  const h = harness()
  h.updates.start()
  await flush()
  const first = h.sockets[0]
  first.packet()
  const lateMessage = first.onmessage
  first.fail()
  assert.equal(h.result.status.connected, false)
  assert.equal(h.result.channels.at(-1), 'reconnecting')
  await h.advance(1000)
  assert.equal(h.result.status.connected, true)
  assert.equal(h.calls.filter(path => path === '/status').length, 2)
  assert.equal(h.sockets.length, 2)
  h.sockets[1].packet({ ...normal, state: 'PAUSED' })
  lateMessage({ data: JSON.stringify({ type: 'status', robot: { ...normal, state: 'EMERGENCY_STOP' } }) })
  assert.equal(h.result.status.state, 'PAUSED')
  assert.equal(h.result.channels.at(-1), 'live')
  h.updates.stop()
})

test('连接仍打开但三秒无有效消息时启动兜底，异常消息不能延长有效期', async () => {
  const h = harness()
  h.updates.start()
  await flush()
  h.sockets[0].packet()
  await h.advance(2000)
  h.sockets[0].onmessage({ data: '{}' })
  await h.advance(1000)
  assert.equal(h.sockets[0].closed, true)
  assert.equal(h.result.channels.at(-1), 'reconnecting')
  assert.ok(h.calls.filter(path => path === '/status').length >= 2)
  h.updates.stop()
})

test('重复连接错误按1、2、4秒退避，不建立重复重连定时器', async () => {
  const h = harness()
  h.updates.start()
  await flush()
  h.sockets[0].fail()
  await h.advance(999)
  assert.equal(h.sockets.length, 1)
  await h.advance(1)
  h.sockets[1].fail()
  await h.advance(1999)
  assert.equal(h.sockets.length, 2)
  await h.advance(1)
  h.sockets[2].fail()
  await h.advance(3999)
  assert.equal(h.sockets.length, 3)
  await h.advance(1)
  assert.equal(h.sockets.length, 4)
  h.updates.stop()
  assert.equal(h.count(), 0)
})

test('WebSocket不可用时继续HTTP轮询，构造失败时也不会中断页面', async () => {
  for (const WebSocketClass of [null, class { constructor() { throw new Error('blocked') } }]) {
    const h = harness({ channelOptions: { WebSocketClass } })
    h.updates.start()
    await flush()
    await h.advance(1000)
    assert.equal(h.result.status.connected, true)
    assert.equal(h.calls.filter(path => path === '/status').length, 2)
    assert.ok(!h.result.channels.includes('live'))
    h.updates.stop()
    assert.equal(h.count(), 0)
  }
})

test('任务退出活动状态后补取终态，期间普通状态心跳不会丢弃最终结果', async () => {
  const pending = deferred()
  const h = harness({ request: path => path === '/tasks/a' ? pending.promise : undefined })
  h.updates.start()
  await flush()
  h.sockets[0].packet({ ...normal, active_task_id: 'a' }, { id: 'a', state: 'running' })
  h.sockets[0].packet(normal, null)
  await h.advance(1000)
  h.sockets[0].packet(normal, null)
  pending.resolve({ id: 'a', state: 'succeeded', progress: { completed_points: 6 } })
  await flush()
  assert.equal(h.result.task.state, 'succeeded')
  assert.equal(h.result.task.progress.completed_points, 6)
  await h.advance(1000)
  assert.equal(h.calls.filter(path => path === '/tasks/a').length, 1)
  h.updates.stop()
})

test('旧任务HTTP结果不能覆盖新任务的推送，也不能覆盖同任务更新的暂停状态', async () => {
  for (const nextId of ['a', 'b']) {
    const pending = deferred()
    const h = harness({ request: path => path === '/tasks/a' ? pending.promise : undefined })
    h.updates.start()
    await flush()
    h.sockets[0].packet({ ...normal, active_task_id: 'a' }, { id: 'a', state: 'running' })
    h.sockets[0].packet(normal)
    await h.advance(1000)
    h.sockets[0].packet({ ...normal, state: 'PAUSED', active_task_id: nextId }, { id: nextId, state: 'paused' })
    pending.resolve({ id: 'a', state: 'succeeded' })
    await flush()
    assert.equal(h.result.task.id, nextId)
    assert.equal(h.result.task.state, 'paused')
    h.updates.stop()
  }
})

test('日志请求失败不伪装成设备离线，增量游标仍可重试', async () => {
  let attempts = 0
  const h = harness({ request: path => {
    if (path === '/health') return { runtime: 'serial' }
    if (path.startsWith('/device/logs')) {
      if (attempts++ === 0) return Promise.reject(new Error('日志失败'))
      return { cursor: 8, entries: [{ seq: 8, text: '设备反馈' }] }
    }
  } })
  h.updates.start()
  h.sockets[0].packet({ ...normal, simulation: false })
  await flush()
  assert.equal(h.result.status.connected, true)
  assert.match(h.result.errors.at(-1), /日志读取失败/)
  await h.advance(1000)
  assert.equal(h.result.logs[0].text, '设备反馈')
  assert.equal(h.calls.filter(path => path === '/device/logs?after=0').length, 2)
  h.updates.stop()
})

test('推送与在途HTTP重叠只追加一次，日志推送静默时恢复HTTP补取', async () => {
  const pending = deferred()
  let reads = 0
  const batch = { session_id: 'a', cursor: 2, entries: [{ seq: 1, text: 'tx' }, { seq: 2, text: 'rx' }] }
  const h = harness({ request: path => {
    if (path === '/health') return { runtime: 'serial' }
    if (path.startsWith('/device/logs')) return reads++ === 0 ? pending.promise : batch
  } })
  const status = { ...normal, simulation: false, log_session_id: 'a' }
  h.updates.start()
  h.sockets[0].packet(status)
  await flush()
  h.sockets[0].packet(status, null, { logs: batch })
  pending.resolve(batch)
  await flush()
  assert.deepEqual(h.result.logs.map(row => row.seq), [1, 2])
  for (let i = 0; i < 2; i++) {
    await h.advance(1000)
    h.sockets[0].packet(status)
  }
  assert.equal(reads, 1)
  await h.advance(1000)
  assert.equal(reads, 2)
  assert.deepEqual(h.result.logs.map(row => row.seq), [1, 2])
  h.updates.stop()
})

test('新会话推送从1开始，旧会话迟到消息和较小游标不能回退已接受位置', async () => {
  const h = harness()
  h.updates.start()
  await flush()
  const socket = h.sockets[0]
  const batch = (session, seq) => ({ logs: { session_id: session, cursor: seq, entries: [{ seq, text: `${session}:${seq}` }] } })
  const status = session => ({ ...normal, log_session_id: session })
  socket.packet(status('a'), null, batch('a', 90))
  socket.packet(status('a'), null, batch('a', 1))
  socket.packet(status('a'), null, batch('a', 90))
  socket.packet(status('b'), null, batch('b', 1))
  socket.packet(status('b'), null, batch('a', 91))
  socket.packet(status('b'), null, batch('b', 1))
  assert.deepEqual(h.result.logs.map(row => row.text), ['a:90', 'b:1'])
  h.updates.stop()
})

test('日志重取与重叠批次不重复追加，清零请求游标也保留已接受位置', async () => {
  const h = harness({ request: path => {
    if (path === '/health') return { runtime: 'serial' }
    if (path.startsWith('/device/logs')) return {
      session_id: 'a', cursor: 2, entries: [{ seq: 1, text: '发送' }, { seq: 2, text: '接收' }, { seq: 2, text: '接收' }],
    }
  } })
  h.updates.start()
  await flush()
  h.sockets[0].packet({ ...normal, simulation: false, log_session_id: 'a' })
  await h.advance(1000)
  h.updates.resetLogs()
  await h.advance(1000)
  assert.deepEqual(h.result.logs.map(row => row.seq), [1, 2])
  assert.equal(h.calls.filter(path => path === '/device/logs?after=0').length, 2)
  h.updates.stop()
})

test('新连接重置期间迟到的旧日志被丢弃，新会话序号可从1开始', async () => {
  const pending = deferred()
  let generation = 'a'
  const h = harness({ request: path => {
    if (path === '/health') return { runtime: 'serial' }
    if (path.startsWith('/device/logs')) return generation === 'a' ? pending.promise
      : { session_id: 'b', cursor: 1, entries: [{ seq: 1, text: '新连接记录' }] }
  } })
  h.updates.start()
  h.sockets[0].packet({ ...normal, simulation: false, log_session_id: 'a' })
  await flush()
  h.updates.resetLogs()
  generation = 'b'
  h.sockets[0].packet({ ...normal, simulation: false, log_session_id: 'b' })
  pending.resolve({ session_id: 'a', cursor: 80, entries: [{ seq: 80, text: '旧记录' }] })
  await flush()
  await h.advance(1000)
  assert.deepEqual(h.result.logs.map(row => row.text), ['新连接记录'])
  h.updates.stop()
})

test('后台先切换日志会话而状态尚未更新时，不用旧游标跳过新会话开头', async () => {
  let generation = 'a'
  const h = harness({ request: path => {
    if (path === '/health') return { runtime: 'serial' }
    if (path.startsWith('/device/logs')) {
      if (generation === 'a') return { session_id: 'a', cursor: 80, entries: [{ seq: 80, text: '旧会话' }] }
      return { session_id: 'b', cursor: 1, entries: path.endsWith('after=0') ? [{ seq: 1, text: '新会话开头' }] : [] }
    }
  } })
  h.updates.start()
  h.sockets[0].packet({ ...normal, simulation: false })
  await flush()
  generation = 'b'
  await h.advance(1000)
  await h.advance(1000)
  assert.deepEqual(h.result.logs.map(row => row.text), ['旧会话', '新会话开头'])
  h.updates.stop()
})

test('兜底读取失败标记离线，迟到失败不能推翻已经恢复的推送', async () => {
  const first = harness({ request: path => path === '/status' ? Promise.reject(new Error('断网')) : undefined })
  first.updates.start()
  await flush()
  assert.equal(first.result.status.connected, false)
  assert.match(first.result.errors[0], /断网/)
  first.updates.stop()

  const pending = deferred()
  const second = harness({ request: path => path === '/status' ? pending.promise : undefined })
  second.updates.start()
  second.sockets[0].packet()
  pending.reject(new Error('旧请求失败'))
  await flush()
  assert.equal(second.result.status.connected, true)
  assert.deepEqual(second.result.errors, [])
  second.updates.stop()
})

test('卸载关闭连接和全部定时器，未完成的HTTP响应不能更新已卸载页面', async () => {
  const pending = deferred()
  const h = harness({ request: path => path === '/status' ? pending.promise : undefined })
  h.updates.start()
  const lateMessage = h.sockets[0].onmessage
  h.updates.stop()
  pending.resolve(normal)
  lateMessage({ data: JSON.stringify({ type: 'status', robot: normal }) })
  await flush()
  await h.advance(20000)
  assert.deepEqual(h.result.status, {})
  assert.equal(h.count(), 0)
  assert.equal(h.sockets.length, 1)
  assert.equal(h.sockets[0].closed, true)
})

test('HTTP兜底下一次读取挂起时，三秒后不再沿用旧在线状态', async () => {
  let count = 0
  const pending = deferred()
  const h = harness({
    channelOptions: { WebSocketClass: null },
    request: path => path === '/status' && count++ > 0 ? pending.promise : undefined,
  })
  h.updates.start()
  await flush()
  assert.equal(h.result.status.connected, true)
  await h.advance(3000)
  assert.equal(h.result.status.connected, false)
  pending.resolve(normal)
  await flush()
  assert.equal(h.result.status.connected, true)
  h.updates.stop()
  assert.equal(h.count(), 0)
})
