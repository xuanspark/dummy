import assert from 'node:assert/strict'
import test from 'node:test'
import { commandButtonEnabled, commandIssue } from '../commandPolicy.mjs'

const online = {
  connected: true,
  enabled: true,
  active: false,
  queue: 0,
  state: 'NORMAL',
  fault: 'none',
  teach_mode: 'OFF',
  teaching: false,
  hand_enabled: true,
  nodes: Array.from({ length: 7 }, (_, index) => ({ id: index + 1, online: true, age_ms: 10 })),
}

test('J7 离线时禁用手爪功能但保留六轴运动', () => {
  const offline = {
    ...online,
    nodes: online.nodes.map(node => node.id === 7 ? { ...node, online: false } : node),
    hand_enabled: false,
  }

  for (const command of ['!HD_O', '!HD_C', '!HD_POS 50', '!HD_EN', '!HD_DIS', '!HD_I 0.5', '!HD_ZERO']) {
    assert.equal(commandButtonEnabled(offline, command), false, command)
    assert.equal(commandIssue(offline, command), 'J7 手爪离线', command)
  }
  assert.equal(commandIssue(offline, '&0,0,90,0,0,0'), '')
  assert.equal(commandIssue(offline, '&0,0,90,0,0,0,2,100'), 'J7 手爪离线')
  assert.equal(commandButtonEnabled(offline, '&0,0,90,0,0,0'), true)
  assert.equal(commandButtonEnabled(offline, '&0,0,90,0,0,0,2,100'), false)
  assert.equal(commandIssue({ ...offline, enabled: false }, '!CALIBRATION'), '')
})

