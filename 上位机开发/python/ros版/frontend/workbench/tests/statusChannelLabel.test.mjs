import assert from 'node:assert/strict'
import test from 'node:test'
import { channelLabel } from '../statusChannel.mjs'

test('未知状态通道显示明确的回退文案', () => {
  assert.equal(channelLabel('future-channel'), '状态通道未知')
  assert.equal(channelLabel('live'), 'WebSocket已连接')
})
