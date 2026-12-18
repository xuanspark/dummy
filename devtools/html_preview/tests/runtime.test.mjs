import test from 'node:test'
import assert from 'node:assert/strict'
import { request, newPoint, readStatus, readLogs } from '../../../test/cs/runtime/api.js'

test('灯效仅失能后可写，开关、模式和自定义模式独立回读', async () => {
  const send = command => request('/device/command', 'POST', { command })
  await assert.rejects(send('!RGB_MODE 2'), /失能/)
  await send('!CLOSE')
  await send('!RGB_OFF')
  for (let mode = 0; mode <= 11; mode++) {
    await send('!RGB_MODE ' + mode)
    assert.equal(readStatus().rgb_mode, mode)
    assert.equal(readStatus().rgb_enabled, false)
  }
  await assert.rejects(send('!RGB_MODE 12'))
  await assert.rejects(send('!RGB_CUSTOM 0 127 256'))
  assert.equal(readStatus().rgb_mode, 11)
  await send('!RGB_CUSTOM 0 127 255')
  await send('!RGB_ON')
  assert.equal(readStatus().rgb_enabled, true)
  assert.equal(readStatus().rgb_mode, 8)
  await send('!RGB_MODE 11')
  await send('!START')
  await send('!HOME')
})

test('急停恢复后启动自动建立 J7 参考，重复启动不覆盖已有开度', async () => {
  const send = command => request('/device/command', 'POST', { command })
  await send('!STOP')
  await send('!RESUME')
  assert.equal(readStatus().hand_reference, false)
  await assert.rejects(send('!HD_POS 45'), /启动时会自动建立/)
  const cursor = readLogs().at(-1).seq
  await send('!START')
  assert.equal(readStatus().hand_reference, true)
  assert.equal(readStatus().hand_percent, 0)
  await send('!HD_POS 45')
  await send('!START')
  assert.equal(readStatus().hand_percent, 45)
  assert.deepEqual(readLogs(cursor).filter(row => row.direction === 'tx').map(row => row.text),
    ['!START', '!HD_POS 45', '!START'])
})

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
