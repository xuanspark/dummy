import test from 'node:test'
import assert from 'node:assert/strict'
import { request, newPoint, readStatus, readLogs } from '../../../test/cs/runtime/api.js'

test('离线程序编辑与任务控制完全通过本地数据完成', async () => {
  const previousFetch = globalThis.fetch
  globalThis.fetch = () => { throw new Error('离线接口不应访问网络') }
  try {
    const program = await request('/programs', 'POST', { name: '交互验收程序', points: [newPoint()] })
    const changed = await request(`/programs/${program.id}`, 'PUT', { name: '修改后的程序', points: [newPoint()], expected_revision: program.revision })
    assert.equal(changed.revision, 2)
    assert.equal((await request(`/programs/${program.id}`)).name, '修改后的程序')
    await assert.rejects(request(`/programs/${program.id}`, 'PUT', { name: '冲突版本', points: [], expected_revision: 1 }))
    const task = await request(`/programs/${program.id}/run`, 'POST', { loops: 2 })
    await assert.rejects(request('/motion', 'POST', newPoint()))
    await request(`/tasks/${task.task_id}/control`, 'POST', { command: 'pause' })
    assert.equal(readStatus().state, 'PAUSED')
    await request(`/tasks/${task.task_id}/control`, 'POST', { command: 'resume' })
    assert.equal((await request(`/tasks/${task.task_id}`)).state, 'running')
    await request(`/tasks/${task.task_id}/control`, 'POST', { command: 'stop' })
    assert.equal(readStatus().active_task_id, null)
    assert.equal((await request(`/tasks/${task.task_id}`)).state, 'stopped')
    assert.ok(readLogs().length > 0)
    await assert.rejects(request('/motion', 'POST', { ...newPoint(), joints_deg: [999, 0, 90, 0, 0, 0] }))
    await assert.rejects(request('/unknown-interface'))
  } finally { globalThis.fetch = previousFetch }
})
