import assert from 'node:assert/strict'
import test from 'node:test'
import { COMMAND_CONFIRMATION_WINDOW_MS, createCommandConfirmation } from '../commandConfirmation.mjs'

const device = { connected: true, port: 'COM3', log_session_id: 'session-1', simulation: false }

test('首次确认建立五分钟窗口，窗口内新指令刷新计时', () => {
  let now = 1000
  const confirmation = createCommandConfirmation(() => now)

  assert.equal(confirmation.active(device), false)
  assert.equal(confirmation.grant(device), true)
  now += COMMAND_CONFIRMATION_WINDOW_MS - 1
  assert.equal(confirmation.active(device), true)
  assert.equal(confirmation.touch(device), true)
  now += COMMAND_CONFIRMATION_WINDOW_MS - 1
  assert.equal(confirmation.active(device), true)
  now += 2
  assert.equal(confirmation.active(device), false)
})

test('设备会话、端口或连接状态变化后必须重新确认', () => {
  const confirmation = createCommandConfirmation(() => 1000)
  confirmation.grant(device)
  assert.equal(confirmation.active({ ...device, log_session_id: 'session-2' }), false)
  assert.equal(confirmation.active({ ...device, port: 'COM4' }), false)
  assert.equal(confirmation.active({ ...device, connected: false }), false)
  assert.equal(confirmation.active(device), true)
})

test('未建立窗口时刷新不会创建确认窗口', () => {
  const confirmation = createCommandConfirmation(() => 1000)
  assert.equal(confirmation.touch(device), false)
  assert.equal(confirmation.active(device), false)
  confirmation.grant(device)
  confirmation.clear()
  assert.equal(confirmation.active(device), false)
})
