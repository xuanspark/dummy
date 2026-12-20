import test from 'node:test'
import assert from 'node:assert/strict'

import {
  requestAiChat,
  requestAiModels,
} from '../src/utils/aiClient.js'

const config = {
  enabled: true,
  format: 'openai-chat',
  baseUrl: 'https://example.test/v1',
  apiKey: 'proxy-key',
  model: 'proxy-model',
  timeoutMs: 1000,
}

function response(payload, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(payload),
  }
}

test('browser requests use the Rust proxy by default', async () => {
  const originalFetch = globalThis.fetch
  const requests = []
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options })
    if (url === '/api/ai/models') return response({ data: [{ id: 'proxy-model' }] })
    return response({ choices: [{ message: { content: 'proxy reply' } }] })
  }

  try {
    const models = await requestAiModels({ config })
    const reply = await requestAiChat({
      config,
      messages: [{ role: 'user', content: 'hello' }],
    })

    assert.deepEqual(models, ['proxy-model'])
    assert.equal(reply, 'proxy reply')
    assert.equal(requests[0].url, '/api/ai/models')
    assert.equal(requests[1].url, '/api/ai/chat')
    assert.equal(requests[0].options.headers.Authorization, undefined)
    assert.equal(requests[1].options.headers.Authorization, undefined)
    assert.equal(JSON.parse(requests[0].options.body).endpoint, 'https://example.test/v1/models')
    assert.equal(JSON.parse(requests[0].options.body).apiKey, 'proxy-key')
    assert.equal(JSON.parse(requests[1].options.body).endpoint, 'https://example.test/v1/chat/completions')
    assert.equal(JSON.parse(requests[1].options.body).apiKey, 'proxy-key')
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('Responses 格式经代理保留完整的 /v1/responses 地址和请求体', async () => {
  const originalFetch = globalThis.fetch
  const requests = []
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options })
    return response({ output_text: '代理链路正常' })
  }

  try {
    const reply = await requestAiChat({
      config: {
        ...config,
        format: 'openai-responses',
        baseUrl: 'https://example.test/v1/responses',
      },
      messages: [
        { role: 'system', content: '请用中文回答。' },
        { role: 'user', content: '请检查 Responses 链路。' },
      ],
    })

    assert.equal(reply, '代理链路正常')
    assert.equal(requests.length, 1)
    assert.equal(requests[0].url, '/api/ai/chat')

    const payload = JSON.parse(requests[0].options.body)
    assert.equal(payload.endpoint, 'https://example.test/v1/responses')
    assert.equal(payload.apiKey, 'proxy-key')
    assert.equal(payload.body.model, 'proxy-model')
    assert.deepEqual(payload.body.input, [
      { role: 'system', content: '请用中文回答。' },
      { role: 'user', content: '请检查 Responses 链路。' },
    ])
    assert.equal(payload.body.temperature, 0.2)
  } finally {
    globalThis.fetch = originalFetch
  }
})
