import test, { afterEach } from 'node:test'
import assert from 'node:assert/strict'

import {
  DeviceClientError,
  connectDevice,
  disconnectDevice,
  getDeviceParameters,
  getDeviceStatus,
  listDevicePorts,
} from '../src/utils/deviceClient.js'

const originalFetch = globalThis.fetch

afterEach(() => {
  globalThis.fetch = originalFetch
})

function response(payload, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (payload === null ? '' : JSON.stringify(payload)),
  }
}

test('串口列表请求使用自定义后端地址并返回设备信息', async () => {
  const requests = []
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options })
    return response({ ports: [{ port: 'COM3', recognized: true }] })
  }

  const result = await listDevicePorts({ baseUrl: 'http://127.0.0.1:8190/' })

  assert.deepEqual(result, { ports: [{ port: 'COM3', recognized: true }] })
  assert.equal(requests[0].url, 'http://127.0.0.1:8190/device/ports')
  assert.equal(requests[0].options.method, 'GET')
  assert.equal(requests[0].options.headers.Accept, 'application/json')
})

test('连接设备请求发送端口和波特率', async () => {
  let request
  globalThis.fetch = async (url, options) => {
    request = { url, options }
    return response({ connected: true, port: 'COM3' })
  }

  const result = await connectDevice(
    { port: 'COM3', baudrate: 250000 },
    { baseUrl: 'http://localhost:8190' },
  )

  assert.deepEqual(result, { connected: true, port: 'COM3' })
  assert.equal(request.url, 'http://localhost:8190/device/connect')
  assert.equal(request.options.method, 'POST')
  assert.equal(request.options.headers['Content-Type'], 'application/json')
  assert.deepEqual(JSON.parse(request.options.body), { port: 'COM3', baudrate: 250000 })
})

test('断开设备和状态读取使用对应接口', async () => {
  const requests = []
  globalThis.fetch = async (url, options) => {
    requests.push({ url, method: options.method })
    return response(url.endsWith('/disconnect') ? { disconnected: true } : { connected: false })
  }

  const disconnected = await disconnectDevice({ baseUrl: 'http://localhost:8190' })
  const status = await getDeviceStatus({ baseUrl: 'http://localhost:8190' })

  assert.deepEqual(disconnected, { disconnected: true })
  assert.deepEqual(status, { connected: false })
  assert.deepEqual(requests, [
    { url: 'http://localhost:8190/device/disconnect', method: 'POST' },
    { url: 'http://localhost:8190/device/status', method: 'GET' },
  ])
})

test('参数读取请求包含 all 节点查询参数', async () => {
  let requestUrl = ''
  globalThis.fetch = async (url, options) => {
    requestUrl = url
    assert.equal(options.method, 'GET')
    return response({ source: 'device', joints: [] })
  }

  const result = await getDeviceParameters({ baseUrl: 'http://localhost:8190/' })

  assert.deepEqual(result, { source: 'device', joints: [] })
  assert.equal(requestUrl, 'http://localhost:8190/device/parameters?joint=all')
})

test('后端返回错误状态时抛出带状态码的客户端错误', async () => {
  globalThis.fetch = async () => response({ error: '串口未连接' }, 409)

  await assert.rejects(
    listDevicePorts({ baseUrl: 'http://localhost:8190' }),
    (error) => {
      assert.ok(error instanceof DeviceClientError)
      assert.equal(error.status, 409)
      assert.equal(error.message, '串口未连接')
      return true
    },
  )
})

test('后端返回非 JSON 内容时抛出客户端错误', async () => {
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    text: async () => '不是 JSON',
  })

  await assert.rejects(
    getDeviceStatus({ baseUrl: 'http://localhost:8190' }),
    (error) => error instanceof DeviceClientError && error.status === 200,
  )
})

test('请求超时会主动终止请求并返回可识别错误', async () => {
  globalThis.fetch = (_url, options) => new Promise((resolve, reject) => {
    options.signal.addEventListener('abort', () => reject({ name: 'AbortError' }))
  })

  await assert.rejects(
    listDevicePorts({ baseUrl: 'http://localhost:8190', timeoutMs: 5 }),
    (error) => error instanceof DeviceClientError && error.message.includes('超时'),
  )
})

test('网络连接失败时返回 Rust 后端连接错误', async () => {
  globalThis.fetch = async () => {
    throw new Error('network down')
  }

  await assert.rejects(
    getDeviceParameters({ baseUrl: 'http://localhost:8190' }),
    (error) => error instanceof DeviceClientError && error.message.includes('无法连接 Rust 后端'),
  )
})
