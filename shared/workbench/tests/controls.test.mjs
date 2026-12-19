import assert from 'node:assert/strict'
import test from 'node:test'
import { controlState, robotStateName } from '../controls.mjs'
import { movementAllowed } from '../diagnostics.mjs'

const normal = { connected: true, enabled: true, state: 'NORMAL', fault: 'none', queue: 0 }

test('急停优先于待核对和旧任务的暂停状态，控制按钮仍保持可触发', () => {
  const status = { ...normal, state: 'EMERGENCY_STOP', requires_review: true, active_task_id: 'a' }
  const task = { id: 'a', state: 'paused' }
  assert.equal(robotStateName(status, task), '急停锁定')
  const controls = controlState(status, task)
  assert.equal(controls.emergency, true)
  assert.equal(controls.paused, false)
  assert.equal(controls.canPause, true)
  assert.equal(controls.canResume, true)
  assert.equal(controls.resumeLabel, '解除急停')
  assert.equal(controls.canStop, true)
})

test('暂停请求尚未落定时仍可触发三枚控制按钮', () => {
  const status = { ...normal, state: 'PAUSE_PENDING' }
  assert.equal(robotStateName(status), '暂停请求处理中')
  assert.equal(controlState(status).canResume, true)
  assert.equal(controlState(status).canPause, true)
  assert.equal(movementAllowed(status), false)
})

test('设备确认暂停后仍保持三枚控制按钮可触发', () => {
  const status = { ...normal, state: 'PAUSED' }
  assert.equal(robotStateName(status), '已暂停')
  assert.equal(controlState(status).canResume, true)
  assert.equal(controlState(status).resumeLabel, '继续运行')
  assert.equal(movementAllowed(status), false)
})

test('急停残留动作或队列时仍保持恢复按钮可触发', () => {
  const status = { ...normal, state: 'EMERGENCY_STOP', requires_review: true }
  assert.equal(controlState(status).canResume, true)
  for (const residual of [{ queue: 1 }, { active: true }, { active_task_id: 'a' }]) {
    assert.equal(controlState({ ...status, ...residual }).canResume, true)
  }
  assert.equal(controlState({ ...status, fault: 'node_safety_latched' }).canResume, true)
})

test('只使用当前活动任务的暂停状态，旧任务不能污染下一轮控制', () => {
  const status = { ...normal, active_task_id: 'new' }
  const previous = { id: 'old', state: 'paused' }
  assert.equal(robotStateName(status, previous), '运行中')
  assert.equal(controlState(status, previous).canPause, true)
  assert.equal(controlState(status, previous).canResume, true)
  assert.equal(controlState(status, { id: 'new', state: 'paused' }).canResume, true)
  assert.equal(controlState(normal, previous).canResume, true)
})

test('离线与节点故障也不隐藏三枚控制按钮', () => {
  const status = { ...normal, state: 'PAUSED', nodes: [{ id: 7, online: false }] }
  assert.equal(controlState(status).canResume, true)
  assert.equal(controlState(status).canStop, true)
  assert.equal(controlState({ ...status, connected: false }).canStop, true)
  assert.equal(robotStateName({ ...status, connected: false }), '设备离线')
  assert.equal(controlState(normal).canPause, true)
  assert.equal(controlState(normal).canResume, true)
})
