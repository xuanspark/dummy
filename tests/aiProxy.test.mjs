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
