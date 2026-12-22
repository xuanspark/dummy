import test from 'node:test'
import assert from 'node:assert/strict'

import {
  AiClientError,
  buildAiContext,
  extractAiModels,
  extractAiReplyText,
  extractAiText,
  normalizeAiRecommendation,
  parseAiJsonText,
  requestAiChat,
  requestAiConnectionTest,
  requestAiModels,
  requestAiRecommendation,
  resolveAiEndpoint,
  resolveAiModelsEndpoint,
} from '../src/utils/aiClient.js'
import { getJointProfile } from '../src/utils/hardwareProfiles.js'

const context = {
  joint: 'J1',
  hardware: { motor: '42 电机（40mm 长）', reducer: 'mini11-50', ratio: 50, currentLimitMax: 2 },
  symptom: 'jitter',
  severity: 'moderate',
  motionState: 'moving',
  params: { reducerRatio: 50, acceleration: 100, speed: 20, currentLimit: 2, kp: 200, ki: 300, kd: 250, kv: 80 },
}

const config = {
  enabled: true,
  format: 'openai-chat',
  baseUrl: 'https://example.test/v1',
  model: 'test-model',
  timeoutMs: 1000,
}

function response(payload, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(payload),
  }
}

function textResponse(text, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => text,
  }
}

test('AI 客户端支持 OpenAI Chat Completions 标准响应和 Markdown JSON', async () => {
  let requestUrl = ''
  let requestBody = null
  const result = await requestAiRecommendation({
    config,
    context,
    fetchImpl: async (url, options) => {
      requestUrl = url
      requestBody = JSON.parse(options.body)
      return response({ choices: [{ message: { content: '```json\n{"next":{"kp":190}}\n```' } }] })
    },
  })

  assert.equal(requestUrl, 'https://example.test/v1/chat/completions')
  assert.equal(requestBody.model, 'test-model')
  assert.equal(requestBody.stream, false)
  assert.deepEqual(result, { next: { kp: 190 } })
})

test('AI 上下文包含全部节点最近一次实机参数，并保留当前节点参数', () => {
  const allNodeParams = {
    J1: { acceleration: 10, kp: 200, ki: 300, kd: 250, kv: 80 },
    J2: { acceleration: 11, kp: 201, ki: 301, kd: 251, kv: 81 },
    J3: null,
  }
  const result = buildAiContext({
    ...context,
    actualParams: allNodeParams.J1,
    allNodeParams,
    parameterSource: '实机缓存',
    profile: getJointProfile('J1'),
  })

  assert.deepEqual(result.actualParams, allNodeParams.J1)
  assert.deepEqual(result.allNodeParams, allNodeParams)
  assert.equal(result.joint, 'J1')
  assert.equal(result.parameterSource, '实机缓存')
})
test('AI 客户端支持 Responses 和 Ollama Chat 响应格式', async () => {
  const responsesResult = await requestAiRecommendation({
    config: { ...config, format: 'openai-responses', baseUrl: 'https://example.test/v1' },
    context,
    fetchImpl: async () => response({ output_text: '{"next":{"kv":76}}' }),
  })
  assert.deepEqual(responsesResult, { next: { kv: 76 } })

  const ollamaResult = await requestAiRecommendation({
    config: { ...config, format: 'ollama-chat', baseUrl: 'http://127.0.0.1:11434' },
    context,
    fetchImpl: async (url, options) => {
      assert.equal(url, 'http://127.0.0.1:11434/api/chat')
      const body = JSON.parse(options.body)
      assert.equal(body.stream, false)
      return response({ message: { content: '{"next":{"speed":18}}' } })
    },
  })
  assert.deepEqual(ollamaResult, { next: { speed: 18 } })
})

test('AI 对话支持 Chat、Responses 和 Ollama 文本响应', async () => {
  const messages = [
    { role: 'system', content: '请用中文回答。' },
    { role: 'user', content: '抖动时先调整哪个参数？' },
  ]

  const chatResult = await requestAiChat({
    config,
    messages,
    fetchImpl: async (url, options) => {
      assert.equal(url, 'https://example.test/v1/chat/completions')
      const body = JSON.parse(options.body)
      assert.deepEqual(body.messages, messages)
      return response({ choices: [{ message: { content: '建议先小幅降低 KP。' } }] })
    },
  })
  assert.equal(chatResult, '建议先小幅降低 KP。')

  const responsesResult = await requestAiChat({
    config: { ...config, format: 'openai-responses' },
    messages,
    fetchImpl: async () => response({ output_text: '先观察位置环抖动。' }),
  })
  assert.equal(responsesResult, '先观察位置环抖动。')

  const ollamaResult = await requestAiChat({
    config: { ...config, format: 'ollama-chat', baseUrl: 'http://127.0.0.1:11434' },
    messages,
    fetchImpl: async () => response({ message: { content: '请先固定运动轨迹再测试。' } }),
  })
  assert.equal(ollamaResult, '请先固定运动轨迹再测试。')
})

test('AI 对话拒绝空消息并保留文本提取能力', async () => {
  assert.equal(extractAiReplyText({ choices: [{ message: { content: '可以先降低 ACC。' } }] }), '可以先降低 ACC。')
  await assert.rejects(
    requestAiChat({ config, messages: [], fetchImpl: async () => response({}) }),
    (error) => error instanceof AiClientError && error.code === 'EMPTY_MESSAGES',
  )
  await assert.rejects(
    requestAiChat({
      config,
      messages: [{ role: 'user', content: '请分析' }],
      fetchImpl: async () => response({ error: 'bad' }, 503),
    }),
    (error) => error instanceof AiClientError && error.code === 'HTTP_ERROR',
  )
})

test('AI 测试连接支持三种接口格式的普通文本', async () => {
  const cases = [
    {
      format: 'openai-chat',
      baseUrl: 'https://example.test/v1',
      endpoint: 'https://example.test/v1/chat/completions',
      payload: { choices: [{ message: { content: '连接成功：Chat' } }] },
    },
    {
      format: 'openai-responses',
      baseUrl: 'https://example.test/v1',
      endpoint: 'https://example.test/v1/responses',
      payload: { output_text: '连接成功：Responses' },
    },
    {
      format: 'ollama-chat',
      baseUrl: 'http://127.0.0.1:11434',
      endpoint: 'http://127.0.0.1:11434/api/chat',
      payload: { message: { content: '连接成功：Ollama' } },
    },
  ]

  for (const item of cases) {
    const reply = await requestAiConnectionTest({
      config: { ...config, format: item.format, baseUrl: item.baseUrl },
      fetchImpl: async (url, options) => {
        assert.equal(url, item.endpoint)
        const requestBody = JSON.parse(options.body)
        assert.equal(requestBody.model, 'test-model')
        return response(item.payload)
      },
    })

    assert.equal(reply, item.payload.choices?.[0]?.message?.content
      || item.payload.output_text
      || item.payload.message?.content)
  }
})

test('AI 测试连接会保留接口错误信息', async () => {
  await assert.rejects(
    requestAiConnectionTest({
      config,
      fetchImpl: async () => response({ error: 'bad' }, 503),
    }),
    (error) => error instanceof AiClientError
      && error.code === 'HTTP_ERROR'
      && error.message.includes('HTTP 503'),
  )
})

test('AI 模型列表支持 OpenAI Chat、Responses 和 Ollama 接口', async () => {
  const cases = [
    {
      format: 'openai-chat',
      baseUrl: 'https://example.test/v1',
      endpoint: 'https://example.test/v1/models',
      payload: { data: [{ id: 'gpt-a' }, { id: 'gpt-b' }] },
    },
    {
      format: 'openai-responses',
      baseUrl: 'https://example.test/v1/responses',
      endpoint: 'https://example.test/v1/models',
      payload: { data: [{ id: 'response-a' }, { id: 'response-b' }] },
    },
    {
      format: 'ollama-chat',
      baseUrl: 'http://127.0.0.1:11434/api/chat',
      endpoint: 'http://127.0.0.1:11434/api/tags',
      payload: { models: [{ name: 'llama3' }, { name: 'qwen' }] },
    },
  ]

  for (const item of cases) {
    const models = await requestAiModels({
      config: { ...config, format: item.format, baseUrl: item.baseUrl, apiKey: 'sk-test' },
      fetchImpl: async (url, options) => {
        assert.equal(url, item.endpoint)
        assert.equal(options.method, 'GET')
        assert.equal(options.body, undefined)
        assert.equal(options.headers.Authorization, 'Bearer sk-test')
        return response(item.payload)
      },
    })

    assert.deepEqual(models, item.payload.data?.map((model) => model.id)
      || item.payload.models.map((model) => model.name))
  }
})

test('AI 模型列表会处理空列表、重复值和完整接口地址', async () => {
  assert.equal(resolveAiModelsEndpoint({ ...config, baseUrl: 'https://example.test/v1' }), 'https://example.test/v1/models')
  assert.equal(resolveAiModelsEndpoint({ ...config, baseUrl: 'https://example.test/v1/chat/completions' }), 'https://example.test/v1/models')
  assert.equal(resolveAiModelsEndpoint({ ...config, format: 'openai-responses', baseUrl: 'https://example.test/v1/responses' }), 'https://example.test/v1/models')
  assert.equal(resolveAiModelsEndpoint({ ...config, format: 'ollama-chat', baseUrl: 'http://127.0.0.1:11434' }), 'http://127.0.0.1:11434/api/tags')
  assert.equal(resolveAiModelsEndpoint({ ...config, format: 'ollama-chat', baseUrl: 'http://127.0.0.1:11434/api' }), 'http://127.0.0.1:11434/api/tags')
  assert.deepEqual(extractAiModels({ data: [{ id: 'gpt-a' }, { id: 'gpt-a' }, { id: '' }, 'gpt-b'] }), ['gpt-a', 'gpt-b'])

  const models = await requestAiModels({
    config: { ...config, apiKey: '' },
    fetchImpl: async (_url, options) => {
      assert.equal(options.headers.Authorization, undefined)
      return response({ data: [] })
    },
  })
  assert.deepEqual(models, [])
})

test('AI 模型列表请求会返回可识别的接口错误', async () => {
  await assert.rejects(
    requestAiModels({
      config: { ...config, apiKey: 'sk-test' },
      fetchImpl: async () => response({ error: 'invalid key' }, 401),
    }),
    (error) => error instanceof AiClientError
      && error.code === 'HTTP_ERROR'
      && error.message.includes('HTTP 401')
      && error.message.includes('invalid key'),
  )
})

test('AI 客户端可以解析接口返回的纯文本 JSON', async () => {
  const result = await requestAiRecommendation({
    config,
    context,
    fetchImpl: async () => textResponse('{"next":{"kp":190}}'),
  })

  assert.deepEqual(result, { next: { kp: 190 } })
})

test('AI 客户端支持完整接口地址并拒绝非 2xx、无效 JSON 和缺少文本', async () => {
  assert.equal(resolveAiEndpoint({ ...config, baseUrl: 'https://example.test/custom' }), 'https://example.test/custom/chat/completions')
  assert.equal(resolveAiEndpoint({ ...config, baseUrl: 'https://example.test/custom/responses', format: 'openai-responses' }), 'https://example.test/custom/responses')
  assert.deepEqual(parseAiJsonText('说明文字 {"next":{"kp":190}}'), { next: { kp: 190 } })
  assert.equal(extractAiText({ output: [{ content: [{ text: '{"next":{"kp":190}}' }] }] }), '{"next":{"kp":190}}')

  await assert.rejects(
    requestAiRecommendation({ config, context, fetchImpl: async () => response({ error: 'bad' }, 401) }),
    (error) => error instanceof AiClientError && error.code === 'HTTP_ERROR',
  )
  await assert.rejects(
    requestAiRecommendation({ config, context, fetchImpl: async () => response({ choices: [{ message: { content: '不是 JSON' } }] }) }),
    (error) => error instanceof AiClientError && error.code === 'INVALID_JSON',
  )
  assert.throws(() => extractAiText({ choices: [] }), (error) => error.code === 'INVALID_RESPONSE')
})

test('AI 请求超时会返回可识别错误，AI 参数越界会被拒绝', async () => {
  await assert.rejects(
    requestAiRecommendation({
      config: { ...config, timeoutMs: 1000 },
      context,
      fetchImpl: (_url, options) => new Promise((resolve, reject) => {
        options.signal.addEventListener('abort', () => reject({ name: 'AbortError' }))
      }),
    }),
    (error) => error instanceof AiClientError && error.code === 'TIMEOUT',
  )

  assert.throws(() => normalizeAiRecommendation({
    recommendation: { next: { kp: 5001 } },
    joint: 'J1',
    profile: getJointProfile('J1'),
    symptom: 'jitter',
    severity: 'moderate',
    motionState: 'moving',
    params: context.params,
  }), (error) => error instanceof AiClientError && error.code === 'INVALID_RECOMMENDATION')
})

test('合法 AI 参数会保留本地字段并重新生成安全命令', () => {
  const result = normalizeAiRecommendation({
    recommendation: {
      title: 'AI 建议',
      next: { kp: 190, kv: 76, reducerRatio: 1 },
      changes: [{ field: 'kp', before: 999, after: 1, delta: -998 }],
    },
    joint: 'J1',
    profile: getJointProfile('J1'),
    symptom: 'jitter',
    severity: 'moderate',
    motionState: 'moving',
    params: context.params,
  })

  assert.equal(result.source, 'AI 分析')
  assert.equal(result.next.kp, 190)
  assert.equal(result.next.kv, 76)
  assert.equal(result.next.reducerRatio, 50)
  assert.equal(result.changes.find((item) => item.field === 'kp').before, 200)
  assert.match(result.commands.pid, /KP 190 KI 300 KD 250 KV 76/)
})

test('AI 不得自动修改 ACC、SPEED 或 CURRENT 限制参数', () => {
  assert.throws(() => normalizeAiRecommendation({
    recommendation: { next: { acceleration: 10, kp: 190 } },
    joint: 'J1',
    profile: getJointProfile('J1'),
    symptom: 'stutter',
    severity: 'moderate',
    motionState: 'moving',
    params: context.params,
  }), (error) => error instanceof AiClientError && error.code === 'CONTROL_PARAMETER_ONLY')
})

test('AI 只返回 changes 时可以组装 next 参数', () => {
  const result = normalizeAiRecommendation({
    recommendation: {
      changes: [
        { field: 'speed', before: 999, after: 20 },
        { field: 'kv', before: 0, after: 76 },
      ],
    },
    joint: 'J1',
    profile: getJointProfile('J1'),
    symptom: 'stutter',
    severity: 'moderate',
    motionState: 'moving',
    params: context.params,
  })

  assert.equal(result.next.speed, 20)
  assert.equal(result.next.kv, 76)
  assert.equal(result.changes.find((item) => item.field === 'speed'), undefined)
})
