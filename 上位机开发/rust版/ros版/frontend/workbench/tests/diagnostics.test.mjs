import assert from 'node:assert/strict'
import test from 'node:test'
import { activeFault, makeFaultSnapshot, movementAllowed, nodeStates } from '../diagnostics.mjs'

const normal = {
  connected: true, enabled: true, state: 'NORMAL', fault: 'none',
  nodes: Array.from({ length: 7 }, (_, index) => ({ id: index + 1, online: true, age_ms: 10 })),
}

test('J1～J6 离线阻止回放，J7 离线保留状态但允许六轴运动', () => {
  const status = structuredClone(normal)
  status.nodes[5].online = false
  status.active = true
  assert.equal(activeFault(status).title, '节点6离线')
  assert.equal(movementAllowed(status), false)
  assert.equal(nodeStates(status)[5].state, 'offline')
  const handOffline = structuredClone(normal)
  handOffline.nodes[6].online = false
  assert.equal(activeFault(handOffline), null)
  assert.equal(movementAllowed(handOffline), true)
  assert.equal(nodeStates(handOffline)[6].state, 'offline')
})

test('锁存故障优先显示原因与节点，不被普通忙碌状态遮盖', () => {
  const status = { ...normal, fault: 'node_safety_latched', fault_detail: { node: '7' }, active: true }
  assert.equal(activeFault(status).title, '节点7：CAN通信安全锁存')
  assert.equal(movementAllowed(status), false)
})

test('清除短提示不影响由设备状态派生的常驻故障', () => {
  const status = { ...normal, state: 'EMERGENCY_STOP' }
  assert.equal(activeFault(status).title, '设备处于急停状态')
  assert.equal(movementAllowed(status), false)
  assert.equal(movementAllowed(normal), true)
})

test('失联不沿用旧节点在线颜色，模拟状态明确标识', () => {
  assert.ok(nodeStates({ ...normal, connected: false }).every(node => node.state === 'unknown'))
  assert.ok(nodeStates({ ...normal, simulation: true }).every(node => node.label === '模拟'))
  assert.equal(activeFault({ connected: false, port_open: true }).key, 'stale')
})

test('故障快照冻结故障时状态与最近日志，不受后续刷新影响', () => {
  const status = structuredClone(normal)
  status.fault = 'hand_feedback_timeout'
  const logs = Array.from({ length: 130 }, (_, index) => ({ text: String(index) }))
  const snapshot = makeFaultSnapshot('local', status, { id: 'task-1' }, logs)
  status.fault = 'none'
  logs[129].text = 'changed'
  assert.equal(snapshot.status.fault, 'hand_feedback_timeout')
  assert.equal(snapshot.logs.length, 120)
  assert.equal(snapshot.logs[119].text, '129')
})
