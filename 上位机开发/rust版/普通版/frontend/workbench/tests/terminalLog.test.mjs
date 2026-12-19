import assert from 'node:assert/strict'
import test from 'node:test'
import { terminalEntries } from '../terminalCommands.mjs'
import { createTerminalLog } from '../terminalLog.mjs'

const start = Date.parse('2026-12-06T12:00:00.000Z')
const entry = (seq, direction, text, offset = seq, source = 'operation') => ({
  seq, direction, text, source, at: new Date(start + offset).toISOString(),
})

function harness(limit = 600) {
  let rows = []
  const terminal = createTerminalLog({ getRows: () => rows, setRows: value => { rows = value }, now: () => start + 100, limit })
  return { ...terminal, rows: () => rows }
}

test('按事件时间与串口序号排列迟到批次，发送与返回保持实际顺序', () => {
  const h = harness()
  h.log('界面状态变化')
  h.receive([entry(3, 'rx', 'Status End', 20), entry(1, 'tx', '#STATUS', 10), entry(2, 'rx', 'Status OK', 20)], { sessionId: 'a' })
  assert.deepEqual(h.rows().map(row => row.text), ['#STATUS', 'Status OK', 'Status End', '界面状态变化'])
  assert.equal(new Set(h.rows().map(row => row.id)).size, 4)
})

test('重叠批次及旧记录重取只接受一次，相同文本的新事务仍保留', () => {
  const h = harness()
  h.receive([entry(1, 'tx', '#GETSPEED'), entry(2, 'rx', 'Speed OK')], { sessionId: 'a' })
  h.receive([entry(2, 'rx', 'Speed OK'), entry(3, 'tx', '#GETSPEED'), entry(4, 'rx', 'Speed OK'), entry(4, 'rx', 'Speed OK')], { sessionId: 'a' })
  assert.deepEqual(h.rows().map(row => row.seq), [1, 2, 3, 4])
})

test('交错的同名命令按各自最后一次回执倒序，组内按序号展开且不改写原始日志', () => {
  const h = harness()
  const event = (seq, direction, text, transaction, offset) => ({
    ...entry(seq, direction, text, offset), transaction_id: transaction,
  })
  const first = event(2, 'rx', 'R:7 Online OK all_online', 7)
  h.receive([event(1, 'tx', 'T:7 #ONLINE', 7), first])
  const initial = terminalEntries(h.rows())[0]
  h.receive([
    first, event(3, 'tx', 'T:8 #ONLINE', 8),
    event(4, 'rx', 'R:8 Online OK all_online', 8),
    event(5, 'rx', 'R:7 J[1] NL', 7, 1),
    event(6, 'rx', 'R:8 Online End', 8),
    event(7, 'rx', 'R:7 Online End', 7),
  ])
  const raw = structuredClone(h.rows())
  const groups = terminalEntries(h.rows())
  assert.deepEqual(groups.map(group => group.lines.map(line => line.displayText)), [
    ['Online OK all_online', 'J[1] NL', 'Online End'],
    ['Online OK all_online', 'Online End'],
    ['#ONLINE'], ['#ONLINE'],
  ])
  assert.deepEqual(groups.map(group => group.level), ['warning', 'success', 'tx', 'tx'])
  assert.equal(groups[0].id, initial.id)
  assert.equal(groups[0].at, raw.at(-1).at)
  assert.equal(groups[0].text, 'R:7 Online OK all_online\nR:7 J[1] NL\nR:7 Online End')
  assert.deepEqual(h.rows(), raw)
})

test('跨会话、无有效事务号或封套不一致的接收消息各自独立，清空后不拼接旧行', () => {
  const h = harness()
  const reply = (seq, text, transaction_id) => ({ ...entry(seq, 'rx', text), transaction_id })
  h.receive([reply(1, 'R:0 Status OK', 0), reply(2, 'R:0 Status End', 0)], { sessionId: 'a' })
  h.receive([
    reply(1, 'R:0 Status OK', 0), reply(2, 'R:1 Status End', 0),
    reply(3, '消息', null), reply(4, '消息', null),
    reply(5, '消息', ''), reply(6, '消息', ''),
  ], { sessionId: 'b' })
  const groups = terminalEntries(h.rows())
  assert.equal(groups.length, 7)
  assert.equal(groups.find(group => group.text === 'R:1 Status End').lines[0].displayText, 'R:1 Status End')
  h.clear()
  h.receive([reply(7, 'R:0 Status End', 0)], { sessionId: 'b' })
  assert.deepEqual(terminalEntries(h.rows()).map(group => group.text), ['R:0 Status End'])
})

test('后台轮询隐藏，手动查询同名命令和轮询异常仍显示', () => {
  const h = harness()
  h.receive([
    entry(1, 'tx', '#STATUS', 1, 'poll'), entry(2, 'rx', 'Status OK', 2, 'poll'),
    entry(3, 'tx', '#STATUS'), entry(4, 'rx', 'Status OK'),
    entry(5, 'error', '事务超时', 5, 'poll'), entry(6, 'rx', 'Status Error: offline', 6, 'poll'),
    entry(7, 'rx', 'CAN_BUS WARN:0 PASSIVE:0 OFFLINE:0', 7, 'poll'),
    entry(8, 'rx', 'R:8 Warning: busy', 8, 'poll'),
  ])
  assert.deepEqual(h.rows().map(row => row.seq), [3, 4, 5, 6, 8])
})

test('清空显示后不重现旧记录，新会话从序号1重新显示', () => {
  const h = harness()
  h.receive([entry(1, 'tx', '#STATUS')], { sessionId: 'a' })
  h.clear()
  h.receive([entry(1, 'tx', '#STATUS'), entry(2, 'rx', 'Status OK')], { sessionId: 'a' })
  h.receive([entry(1, 'tx', '#STATUS', 3)], { sessionId: 'b' })
  assert.deepEqual(h.rows().map(row => row.id), ['a:2', 'b:1'])
})

test('连接成功和指令完成提示不进入终端显示', () => {
  const h = harness()
  h.log('串口连接成功，已回读设备状态')
  h.log('设备已确认指令完成')
  h.log('设备状态已更新')
  assert.deepEqual(h.rows().map(row => row.text), ['设备状态已更新'])
})

test('跨日记录按完整时间排序，达到显示上限后不回放早期记录', () => {
  const h = harness(2)
  h.receive([
    { ...entry(1, 'tx', '第一条'), at: '2026-12-06T23:59:59.999+08:00' },
    { ...entry(2, 'rx', '第二条'), at: '2026-12-07T00:00:00.001+08:00' },
    { ...entry(3, 'rx', '第三条'), at: '2026-12-07T00:00:00.002+08:00' },
  ])
  h.receive([entry(1, 'tx', '第一条')])
  assert.deepEqual(h.rows().map(row => row.text), ['第二条', '第三条'])
})
