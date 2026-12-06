import assert from 'node:assert/strict'
import test from 'node:test'
import { controlState, robotStateName } from '../controls.mjs'
import { movementAllowed } from '../diagnostics.mjs'

const normal = { connected: true, enabled: true, state: 'NORMAL', fault: 'none', queue: 0 }

test('急停优先于待核对和旧任务的暂停状态，不显示为暂停', () => {
  const status = { ...normal, state: 'EMERGENCY_STOP', requires_review: true, active_task_id: 'a' }
  const task = { id: 'a', state: 'paused' }
  assert.equal(robotStateName(status, task), '急停锁定')
  const controls = controlState(status, task)
  assert.equal(controls.emergency, true)
  assert.equal(controls.paused, false)
  assert.equal(controls.canPause, false)
  assert.equal(controls.canResume, false)
  assert.equal(controls.resumeLabel, '解除急停')
  assert.equal(controls.canStop, true)
})

test('暂停请求尚未落定时不能恢复或提交新点位', () => {
  const status = { ...normal, state: 'PAUSE_PENDING' }
  assert.equal(robotStateName(status), '暂停请求处理中')
  assert.equal(controlState(status).canResume, false)
  assert.equal(controlState(status).canPause, false)
  assert.equal(movementAllowed(status), false)
})

test('设备确认暂停后才允许继续，设备没有活动标志也不能插入新动作', () => {
  const status = { ...normal, state: 'PAUSED' }
  assert.equal(robotStateName(status), '已暂停')
  assert.equal(controlState(status).canResume, true)
  assert.equal(controlState(status).resumeLabel, '继续运行')
  assert.equal(movementAllowed(status), false)
})

test('急停残留动作或队列时不可恢复，清空后才能单独解除', () => {
  const status = { ...normal, state: 'EMERGENCY_STOP', requires_review: true }
  assert.equal(controlState(status).canResume, true)
  for (const residual of [{ queue: 1 }, { active: true }, { active_task_id: 'a' }]) {
    assert.equal(controlState({ ...status, ...residual }).canResume, false)
  }
  assert.equal(controlState({ ...status, fault: 'node_safety_latched' }).canResume, false)
})

test('只使用当前活动任务的暂停状态，旧任务不能污染下一轮控制', () => {
  const status = { ...normal, active_task_id: 'new' }
  const previous = { id: 'old', state: 'paused' }
  assert.equal(robotStateName(status, previous), '运行中')
  assert.equal(controlState(status, previous).canPause, true)
  assert.equal(controlState(status, previous).canResume, false)
  assert.equal(controlState(status, { id: 'new', state: 'paused' }).canResume, true)
  assert.equal(controlState(normal, previous).canResume, false)
})

test('离线与节点故障不放行暂停恢复，在线急停不受故障阻塞', () => {
  const status = { ...normal, state: 'PAUSED', nodes: [{ id: 7, online: false }] }
  assert.equal(controlState(status).canResume, false)
  assert.equal(controlState(status).canStop, true)
  assert.equal(controlState({ ...status, connected: false }).canStop, false)
  assert.equal(robotStateName({ ...status, connected: false }), '设备离线')
  assert.equal(controlState(normal).canPause, false)
  assert.equal(controlState(normal).canResume, false)
})
