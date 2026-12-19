const DEFAULT_BASE_URL = import.meta.env?.VITE_DEVICE_BACKEND_URL || '/api'

export class DeviceClientError extends Error {
  constructor(message, status = 0) {
    super(message)
    this.name = 'DeviceClientError'
    this.status = status
  }
}

function normalizeBaseUrl(baseUrl) {
  return String(baseUrl || DEFAULT_BASE_URL).replace(/\/$/, '')
}

async function requestJson(path, options = {}) {
  const controller = new AbortController()
  const timeoutId = globalThis.setTimeout(() => controller.abort(), options.timeoutMs || 8000)

  try {
    const response = await fetch(`${normalizeBaseUrl(options.baseUrl)}${path}`, {
      ...options,
      timeoutMs: undefined,
      baseUrl: undefined,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {}),
      },
    })
    const text = await response.text()
    let payload = null
    try {
      payload = text ? JSON.parse(text) : null
    } catch {
      throw new DeviceClientError('后端返回的内容不是有效 JSON', response.status)
    }

    if (!response.ok) {
      throw new DeviceClientError(payload?.error || payload?.message || `后端请求失败（${response.status}）`, response.status)
    }
    return payload
  } catch (error) {
    if (error instanceof DeviceClientError) throw error
    if (error?.name === 'AbortError') throw new DeviceClientError('后端请求超时，请确认 Rust 服务正在运行')
    throw new DeviceClientError('无法连接 Rust 后端，请确认服务已启动')
  } finally {
    globalThis.clearTimeout(timeoutId)
  }
}

export function listDevicePorts(options = {}) {
  return requestJson('/device/ports', { ...options, method: 'GET' })
}

export function connectDevice({ port, baudrate = 115200 }, options = {}) {
  return requestJson('/device/connect', {
    ...options,
    method: 'POST',
    body: JSON.stringify({ port, baudrate }),
  })
}

export function disconnectDevice(options = {}) {
  return requestJson('/device/disconnect', { ...options, method: 'POST' })
}

export function getDeviceStatus(options = {}) {
  return requestJson('/device/status', { ...options, method: 'GET' })
}

export function getDeviceParameters(options = {}) {
  return requestJson('/device/parameters?joint=all', { ...options, method: 'GET' })
}

export const DEVICE_BAUDRATE_OPTIONS = Object.freeze([115200, 250000])
