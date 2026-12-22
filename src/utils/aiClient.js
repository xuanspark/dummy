import {
  ACCELERATION_MAX,
  ACCELERATION_MIN,
  PID_MAX,
  SPEED_MAX,
} from './calculations.js'
import {
  buildTuningRecommendationFromNext,
  CONTROL_PARAMETER_FIELDS,
  getParameterMeta,
} from './tuningAdvisor.js'

export const DEFAULT_AI_CONFIG = Object.freeze({
  enabled: false,
  format: 'openai-chat',
  baseUrl: '',
  apiKey: '',
  model: '',
  temperature: 0.2,
  timeoutMs: 15000,
  systemPrompt: '',
})

export const AI_FORMAT_OPTIONS = Object.freeze([
  { value: 'openai-chat', label: 'OpenAI 兼容 Chat Completions' },
  { value: 'openai-responses', label: 'OpenAI Responses' },
  { value: 'ollama-chat', label: 'Ollama Chat' },
])

const DEFAULT_SYSTEM_PROMPT = '你是机械臂参数调试助手。只根据给出的硬件和现象提出保守建议，不要生成硬件控制命令。ACC、SPEED、CURRENT 是运动或安全限制参数，控制问题优先只建议 KP、KI、KD、KV。请只返回 JSON。'
const PARAMETER_FIELDS = ['acceleration', 'speed', 'currentLimit', 'kp', 'ki', 'kd', 'kv']

export class AiClientError extends Error {
  constructor(message, code = 'AI_REQUEST_FAILED') {
    super(message)
    this.name = 'AiClientError'
    this.code = code
  }
}

export function normalizeAiConfig(config = {}) {
  const formatAliases = {
    'chat-completions': 'openai-chat',
    'openai-chat': 'openai-chat',
    'responses': 'openai-responses',
    'openai-responses': 'openai-responses',
    'ollama': 'ollama-chat',
    'ollama-chat': 'ollama-chat',
  }

  return {
    ...DEFAULT_AI_CONFIG,
    ...config,
    enabled: Boolean(config.enabled),
    format: formatAliases[config.format] || DEFAULT_AI_CONFIG.format,
    baseUrl: String(config.baseUrl || '').trim(),
    apiKey: String(config.apiKey || ''),
    model: String(config.model || '').trim(),
    temperature: Number.isFinite(Number(config.temperature))
      ? Math.min(2, Math.max(0, Number(config.temperature)))
      : DEFAULT_AI_CONFIG.temperature,
    timeoutMs: Number.isFinite(Number(config.timeoutMs))
      ? Math.min(120000, Math.max(1000, Number(config.timeoutMs)))
      : DEFAULT_AI_CONFIG.timeoutMs,
    systemPrompt: String(config.systemPrompt || '').trim(),
  }
}

function stripTrailingSlash(value) {
  return value.replace(/\/+$/, '')
}

function hasKnownEndpoint(value) {
  return /\/(chat\/completions|responses|api\/chat)$/.test(value)
}

function stripKnownChatEndpoint(value) {
  return value.replace(/\/(chat\/completions|responses|api\/chat)$/, '')
}

export function resolveAiEndpoint(config) {
  const normalized = normalizeAiConfig(config)
  if (!normalized.baseUrl) {
    throw new AiClientError('请先填写 AI 接口地址', 'MISSING_BASE_URL')
  }

  const baseUrl = stripTrailingSlash(normalized.baseUrl)
  if (hasKnownEndpoint(baseUrl)) return baseUrl

  const path = normalized.format === 'openai-responses'
    ? '/responses'
    : normalized.format === 'ollama-chat'
      ? '/api/chat'
      : '/chat/completions'
  return `${baseUrl}${path}`
}

export function resolveAiModelsEndpoint(config) {
  const normalized = normalizeAiConfig(config)
  if (!normalized.baseUrl) {
    throw new AiClientError('请先填写 AI 接口地址', 'MISSING_BASE_URL')
  }

  const baseUrl = stripTrailingSlash(normalized.baseUrl)
  if (normalized.format === 'ollama-chat') {
    if (baseUrl.endsWith('/api/tags')) return baseUrl
    const rootUrl = stripKnownChatEndpoint(baseUrl)
    if (rootUrl.endsWith('/api')) return `${rootUrl}/tags`
    return `${rootUrl}/api/tags`
  }

  if (baseUrl.endsWith('/models')) return baseUrl
  return `${stripKnownChatEndpoint(baseUrl)}/models`
}

function toPrompt(context) {
  return [
    '请分析以下机械臂调参场景，并只返回一个 JSON 对象。',
    'next 至少包含一个需要调整的控制参数，参数只能使用 kp、ki、kd、kv。ACC、SPEED、CURRENT 只能作为上下文中的限制值，不能自动修改。',
    'allNodeParams 包含 J1～J7 最近一次实机回读参数。请先比较全部节点，再结合 joint 指定的当前节点给出建议。缺少缓存的节点值为 null，不要猜测缺失数据。',
    '不要返回控制命令，不要修改 reducerRatio。',
    JSON.stringify(context, null, 2),
    'JSON 格式示例：{"title":"建议标题","summary":"简短总结","warning":"安全提示","changes":[{"field":"kp","before":200,"after":190,"direction":"减小","delta":-10}],"steps":["先测试第一项"],"next":{"kp":190}}',
  ].join('\n')
}

function buildMessages(config, context) {
  return [
    { role: 'system', content: config.systemPrompt || DEFAULT_SYSTEM_PROMPT },
    { role: 'user', content: toPrompt(context) },
  ]
}

function buildRequest(config, context) {
  const messages = buildMessages(config, context)

  if (config.format === 'openai-responses') {
    return {
      body: {
        model: config.model,
        instructions: messages[0].content,
        input: messages[1].content,
        temperature: config.temperature,
      },
      headers: {},
    }
  }

  if (config.format === 'ollama-chat') {
    return {
      body: {
        model: config.model,
        messages,
        stream: false,
        options: { temperature: config.temperature },
      },
      headers: {},
    }
  }

  return {
    body: {
      model: config.model,
      messages,
      temperature: config.temperature,
      stream: false,
    },
    headers: {},
  }
}

function contentToText(content) {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return content
    .map((part) => {
      if (typeof part === 'string') return part
      return part?.text || part?.content || ''
    })
    .join('')
}

export function extractAiText(payload) {
  const candidates = [
    payload?.choices?.[0]?.message?.content,
    payload?.choices?.[0]?.text,
    payload?.output_text,
    payload?.message?.content,
  ]

  for (const candidate of candidates) {
    const text = contentToText(candidate)
    if (text.trim()) return text.trim()
  }

  if (payload && typeof payload === 'object' && !Array.isArray(payload)
    && (payload.next || Array.isArray(payload.changes))) {
    return JSON.stringify(payload)
  }

  if (Array.isArray(payload?.output)) {
    const text = payload.output
      .flatMap((item) => item?.content || [])
      .map((item) => item?.text || item?.content || '')
      .join('')
    if (text.trim()) return text.trim()
  }

  throw new AiClientError('AI 响应中没有可读取的文本', 'INVALID_RESPONSE')
}

export function extractAiReplyText(payload) {
  return extractAiText(payload)
}

export function parseAiJsonText(text) {
  const cleaned = String(text || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim()

  try {
    const parsed = JSON.parse(cleaned)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('not object')
    }
    return parsed
  } catch {
    const start = cleaned.indexOf('{')
    const end = cleaned.lastIndexOf('}')
    if (start >= 0 && end > start) {
      try {
        const parsed = JSON.parse(cleaned.slice(start, end + 1))
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed
      } catch {
        // 继续抛出统一的中文错误。
      }
    }
    throw new AiClientError('AI 返回内容不是有效 JSON', 'INVALID_JSON')
  }
}

async function readResponseBody(response) {
  const text = await response.text().catch(() => '')
  if (!text.trim()) return {}

  try {
    return JSON.parse(text)
  } catch {
    return { output_text: text }
  }
}

function resolveAiFetch(fetchImpl) {
  const useProxy = fetchImpl === undefined || fetchImpl === globalThis.fetch
  const requestFetch = useProxy ? globalThis.fetch : fetchImpl
  if (typeof requestFetch !== 'function') {
    throw new AiClientError('当前浏览器不支持网络请求', 'FETCH_UNAVAILABLE')
  }
  return { requestFetch, useProxy }
}

function createAiRequest({ useProxy, proxyPath, endpoint, apiKey, body, signal }) {
  if (useProxy) {
    const proxyBody = { endpoint, apiKey }
    if (body !== undefined) proxyBody.body = body
    return {
      url: proxyPath,
      options: {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(proxyBody),
        signal,
      },
    }
  }

  const options = {
    method: body === undefined ? 'GET' : 'POST',
    headers: {},
    signal,
  }
  if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json'
    options.body = JSON.stringify(body)
  }
  if (apiKey) options.headers.Authorization = `Bearer ${apiKey}`
  return { url: endpoint, options }
}

export function extractAiModels(payload) {
  const values = Array.isArray(payload?.data)
    ? payload.data
    : Array.isArray(payload?.models)
      ? payload.models
      : []

  const models = values
    .map((item) => {
      if (typeof item === 'string') return item.trim()
      if (!item || typeof item !== 'object') return ''
      return String(item.id || item.name || item.model || '').trim()
    })
    .filter(Boolean)

  return [...new Set(models)]
}

export async function requestAiModels({
  config,
  fetchImpl,
} = {}) {
  const normalized = normalizeAiConfig(config)
  if (fetchImpl !== undefined && typeof fetchImpl !== 'function') {
    throw new AiClientError('当前浏览器不支持网络请求', 'FETCH_UNAVAILABLE')
  }

  const endpoint = resolveAiModelsEndpoint(normalized)
  const { requestFetch, useProxy } = resolveAiFetch(fetchImpl)
  const headers = {}
  if (normalized.apiKey) headers.Authorization = `Bearer ${normalized.apiKey}`

  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), normalized.timeoutMs)

  try {
    let response
    try {
      const request = createAiRequest({
        useProxy,
        proxyPath: '/api/ai/models',
        endpoint,
        apiKey: normalized.apiKey,
        signal: controller.signal,
      })
      if (!useProxy) request.options.headers = { ...request.options.headers, ...headers }
      response = await requestFetch(request.url, request.options)
    } catch (error) {
      if (error?.name === 'AbortError') {
        throw new AiClientError('获取模型列表超时，请检查接口地址或网络', 'TIMEOUT')
      }
      throw new AiClientError('获取模型列表失败，可能是网络或跨域限制', 'NETWORK_ERROR')
    }

    if (!response?.ok) {
      const detail = typeof response?.text === 'function'
        ? await response.text().catch(() => '')
        : ''
      const suffix = detail ? `：${detail.slice(0, 120)}` : ''
      throw new AiClientError(`获取模型列表接口返回 HTTP ${response?.status || '错误'}${suffix}`, 'HTTP_ERROR')
    }

    return extractAiModels(await readResponseBody(response))
  } finally {
    clearTimeout(timeoutId)
  }
}

export const requestAiModelList = requestAiModels

export async function requestAiRecommendation({
  config,
  context,
  fetchImpl,
} = {}) {
  const normalized = normalizeAiConfig(config)
  if (!normalized.model) {
    throw new AiClientError('请先填写 AI 模型名称', 'MISSING_MODEL')
  }
  if (fetchImpl !== undefined && typeof fetchImpl !== 'function') {
    throw new AiClientError('当前浏览器不支持网络请求', 'FETCH_UNAVAILABLE')
  }

  const endpoint = resolveAiEndpoint(normalized)
  const request = buildRequest(normalized, context)
  const { requestFetch, useProxy } = resolveAiFetch(fetchImpl)
  const headers = {
    'Content-Type': 'application/json',
    ...request.headers,
  }
  if (normalized.apiKey) headers.Authorization = `Bearer ${normalized.apiKey}`

  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), normalized.timeoutMs)

  try {
    let response
    try {
      const target = createAiRequest({
        useProxy,
        proxyPath: '/api/ai/chat',
        endpoint,
        apiKey: normalized.apiKey,
        body: request.body,
        signal: controller.signal,
      })
      if (!useProxy) target.options.headers = { ...target.options.headers, ...headers }
      response = await requestFetch(target.url, target.options)
    } catch (error) {
      if (error?.name === 'AbortError') {
        throw new AiClientError('AI 请求超时，请检查接口地址或网络', 'TIMEOUT')
      }
      throw new AiClientError('AI 请求失败，可能是网络或跨域限制', 'NETWORK_ERROR')
    }

    if (!response?.ok) {
      const detail = typeof response?.text === 'function'
        ? await response.text().catch(() => '')
        : ''
      const suffix = detail ? `：${detail.slice(0, 120)}` : ''
      throw new AiClientError(`AI 接口返回 HTTP ${response?.status || '错误'}${suffix}`, 'HTTP_ERROR')
    }

    const payload = await readResponseBody(response)
    return parseAiJsonText(extractAiText(payload))
  } finally {
    clearTimeout(timeoutId)
  }
}

function buildChatRequest(config, messages) {
  if (config.format === 'openai-responses') {
    return {
      body: {
        model: config.model,
        input: messages,
        temperature: config.temperature,
      },
      headers: {},
    }
  }

  if (config.format === 'ollama-chat') {
    return {
      body: {
        model: config.model,
        messages,
        stream: false,
        options: { temperature: config.temperature },
      },
      headers: {},
    }
  }

  return {
    body: {
      model: config.model,
      messages,
      temperature: config.temperature,
      stream: false,
    },
    headers: {},
  }
}

export async function requestAiChat({
  config,
  messages = [],
  fetchImpl,
} = {}) {
  const normalized = normalizeAiConfig(config)
  if (!normalized.model) {
    throw new AiClientError('请先填写 AI 模型名称', 'MISSING_MODEL')
  }
  if (!Array.isArray(messages) || messages.length === 0) {
    throw new AiClientError('AI 对话内容不能为空', 'EMPTY_MESSAGES')
  }
  if (fetchImpl !== undefined && typeof fetchImpl !== 'function') {
    throw new AiClientError('当前浏览器不支持网络请求', 'FETCH_UNAVAILABLE')
  }

  const endpoint = resolveAiEndpoint(normalized)
  const request = buildChatRequest(normalized, messages)
  const { requestFetch, useProxy } = resolveAiFetch(fetchImpl)
  const headers = {
    'Content-Type': 'application/json',
    ...request.headers,
  }
  if (normalized.apiKey) headers.Authorization = `Bearer ${normalized.apiKey}`

  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), normalized.timeoutMs)

  try {
    let response
    try {
      const target = createAiRequest({
        useProxy,
        proxyPath: '/api/ai/chat',
        endpoint,
        apiKey: normalized.apiKey,
        body: request.body,
        signal: controller.signal,
      })
      if (!useProxy) target.options.headers = { ...target.options.headers, ...headers }
      response = await requestFetch(target.url, target.options)
    } catch (error) {
      if (error?.name === 'AbortError') {
        throw new AiClientError('AI 请求超时，请检查接口地址或网络', 'TIMEOUT')
      }
      throw new AiClientError('AI 请求失败，可能是网络或跨域限制', 'NETWORK_ERROR')
    }

    if (!response?.ok) {
      const detail = typeof response?.text === 'function'
        ? await response.text().catch(() => '')
        : ''
      const suffix = detail ? `：${detail.slice(0, 120)}` : ''
      throw new AiClientError(`AI 接口返回 HTTP ${response?.status || '错误'}${suffix}`, 'HTTP_ERROR')
    }

    const payload = await readResponseBody(response)
    return extractAiReplyText(payload)
  } finally {
    clearTimeout(timeoutId)
  }
}

export async function requestAiConnectionTest({
  config,
  fetchImpl,
} = {}) {
  return requestAiChat({
    config,
    messages: [
      {
        role: 'system',
        content: '你正在执行接口连通性测试。请返回简短的纯文本，不要返回调参 JSON。',
      },
      {
        role: 'user',
        content: '请回复“连接成功”。',
      },
    ],
    fetchImpl,
  })
}

function roundParameter(value, field) {
  const digits = getParameterMeta(field)?.digits ?? 4
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function validateParameter(field, value, profile) {
  if (!Number.isFinite(value)) return '必须是数字'
  if (field === 'acceleration' && (value < ACCELERATION_MIN || value > ACCELERATION_MAX)) {
    return '超出 ACC 允许范围'
  }
  if (field === 'speed' && (value < 0 || value > SPEED_MAX)) return '超出 SPEED 允许范围'
  if (field === 'currentLimit' && (value < 0.001 || value > profile.currentLimitMax)) {
    return '超出当前硬件的 CURRENT 上限'
  }
  if (['kp', 'ki', 'kd', 'kv'].includes(field) && (!Number.isInteger(value) || value < 0 || value > PID_MAX)) {
    return '必须是 0～5000 的整数'
  }
  return ''
}

function normalizeSteps(value, fallback) {
  if (!Array.isArray(value)) return fallback
  const steps = value.filter((item) => typeof item === 'string' && item.trim()).map((item) => item.trim())
  return steps.length ? steps.slice(0, 5) : fallback
}

export function normalizeAiRecommendation({
  recommendation,
  joint,
  profile,
  symptom,
  severity,
  motionState,
  params,
}) {
  const patch = recommendation?.next
    && typeof recommendation.next === 'object'
    && !Array.isArray(recommendation.next)
    ? recommendation.next
    : Array.isArray(recommendation?.changes)
      ? recommendation.changes.reduce((result, change) => {
        if (change && PARAMETER_FIELDS.includes(change.field) && Object.prototype.hasOwnProperty.call(change, 'after')) {
          result[change.field] = change.after
        }
        return result
      }, {})
      : null
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    throw new AiClientError('AI 返回缺少 next 参数对象', 'INVALID_RECOMMENDATION')
  }

  const limitFields = ['acceleration', 'speed', 'currentLimit']
  const changedLimitField = limitFields.find((field) => (
    Object.prototype.hasOwnProperty.call(patch, field)
    && Number(patch[field]) !== Number(params[field])
  ))
  if (changedLimitField) {
    throw new AiClientError(
      `AI 不得自动修改 ${getParameterMeta(changedLimitField)?.label || changedLimitField} 限制参数`,
      'CONTROL_PARAMETER_ONLY',
    )
  }

  const next = { ...params }
  let changed = 0
  for (const field of CONTROL_PARAMETER_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(patch, field)) continue
    const value = Number(patch[field])
    const error = validateParameter(field, value, profile)
    if (error) throw new AiClientError(`AI 返回的 ${field} ${error}`, 'INVALID_RECOMMENDATION')
    next[field] = roundParameter(value, field)
    if (Number(next[field]) !== Number(params[field])) changed += 1
  }

  if (!changed) throw new AiClientError('AI 没有返回可应用的参数变化', 'INVALID_RECOMMENDATION')

  const local = buildTuningRecommendationFromNext({
    joint,
    profile,
    symptom,
    severity,
    motionState,
    params,
    next,
    metadata: {
      title: typeof recommendation.title === 'string' && recommendation.title.trim()
        ? recommendation.title.trim()
        : undefined,
      summary: typeof recommendation.summary === 'string' && recommendation.summary.trim()
        ? recommendation.summary.trim()
        : undefined,
      reason: typeof recommendation.reason === 'string' && recommendation.reason.trim()
        ? recommendation.reason.trim()
        : undefined,
      warning: typeof recommendation.warning === 'string' && recommendation.warning.trim()
        ? recommendation.warning.trim()
        : undefined,
      steps: normalizeSteps(recommendation.steps, undefined),
    },
  })

  return {
    ...local,
    title: local.title || 'AI 调参建议',
    summary: local.summary || 'AI 已根据当前硬件和现象生成建议。',
    warning: local.warning || 'AI 建议仍需在安全条件下逐项实测。',
    steps: local.steps || ['先应用一项参数变化并完成同一段动作测试。'],
    source: 'AI 分析',
  }
}

export function buildAiContext({
  joint,
  profile,
  symptom,
  severity,
  motionState,
  params,
  actualParams,
  allNodeParams,
  parameterSource,
}) {
  return {
    joint,
    hardware: {
      motor: profile.motor,
      reducer: profile.reducer,
      ratio: profile.ratio,
      currentLimitMax: profile.currentLimitMax,
      firmwareReductionRatio: profile.firmwareReductionRatio,
      mappingWarning: profile.mappingWarning,
    },
    symptom,
    severity,
    motionState,
    params,
    actualParams: actualParams || {},
    // 保留全部节点最近一次实机回读值，当前节点仍由 joint/actualParams 标识。
    allNodeParams: allNodeParams && typeof allNodeParams === 'object' ? allNodeParams : {},
    parameterSource: parameterSource || '本地默认',
  }
}
