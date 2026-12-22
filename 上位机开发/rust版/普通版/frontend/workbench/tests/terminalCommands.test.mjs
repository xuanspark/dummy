import assert from 'node:assert/strict'
import test from 'node:test'
import { completeCommand, createCommandHistory, terminalDisplay, terminalExportText } from '../terminalCommands.mjs'

const commands = ['#STATUS', '#GETJPOS', '#GETSPEED', '!HD_C', '!HD_POS'].map(name => ({ name, example: name }))

test('补全只使用目录，忽略大小写并保留多候选，不补全参数', () => {
  assert.equal(completeCommand('  #sta', commands).value, '#STATUS')
  assert.equal(completeCommand('#get', commands).value, '#GET')
  assert.equal(completeCommand('#get', commands).matches.length, 2)
  for (const value of ['', '!HD_POS 5', '#UNKNOWN']) {
    assert.deepEqual(completeCommand(value, commands), { value, matches: [] })
  }
})

test('命令历史保留输入草稿并合并相邻重复命令', () => {
  const history = createCommandHistory(2)
  history.push(' #STATUS ')
  history.push('#STATUS')
  history.push('#GETJPOS')
  history.push('#GETSPEED')
  assert.equal(history.size(), 2)
  assert.equal(history.recall(-1, 'draft'), '#GETSPEED')
  assert.equal(history.recall(-1), '#GETJPOS')
  assert.equal(history.recall(-1), '#GETJPOS')
  assert.equal(history.recall(1), '#GETSPEED')
  assert.equal(history.recall(1), 'draft')
})

test('只剥离匹配事务号的封套，原始文本和字段保持完整', () => {
  for (const [direction, envelope, marker] of [['tx', 'T', '>>>'], ['rx', 'R', '<<<']]) {
    const raw = { text: `${envelope}:42 Command OK`, direction, transactionId: 42, seq: 7 }
    const display = terminalDisplay(raw)
    assert.equal(display.displayText, 'Command OK')
    assert.equal(display.text, raw.text)
    assert.equal(display.marker, marker)
    assert.equal(display.seq, 7)
    assert.equal(terminalDisplay({ ...raw, transactionId: 43 }).displayText, raw.text)
    assert.equal(terminalDisplay({ ...raw, transactionId: null }).displayText, raw.text)
  }
  assert.equal(terminalDisplay({ direction: 'error', text: 'Error: disconnected' }).marker, '!!!')
  assert.equal(terminalDisplay({ direction: 'rx', text: 'Error: node offline' }).error, true)
  assert.equal(terminalDisplay({ direction: 'rx', text: 'Status OK' }).error, false)
})

test('终端区分接收明细、完成回执和异常，方向与等级互不覆盖', () => {
  const replies = {
    rx: ['Status OK STATE:NORMAL', 'Online OK all_online', 'GetLimit Begin STATE:NORMAL',
      'CAN_TX ERROR:0 LAST_ERR:0', 'CAN_BUS WARN:0 PASSIVE:0 OFFLINE:0', 'FAULT:none FINISHED:0'],
    success: ['GetSpeed OK SPEED:5', 'Move OK STATE:NORMAL', 'Status End', 'Online End', 'GetLimit End'],
    warning: ['Online OK has_offline', 'J[2] NL', 'CAN_BUS WARN:1', 'Warning: high load',
      'Reboot OK', 'OffsetJ OK all rebooting'],
    error: ['Move Error: busy', 'Move Replaced MODE:2', 'FAULT:arm_feedback_timeout', 'NOT OK'],
  }
  for (const [level, samples] of Object.entries(replies)) {
    for (const sample of samples) {
      const row = terminalDisplay({ direction: 'rx', text: 'R:37 ' + sample, transactionId: 37 })
      assert.equal(row.level, level, sample)
      assert.equal(row.direction, 'rx')
      assert.equal(row.error, level === 'error')
    }
  }
  assert.equal(terminalDisplay({ direction: 'tx', text: '#STATUS' }).level, 'tx')
  const system = text => terminalDisplay({ direction: 'system', text }).level
  assert.equal(system('识别到 1 个端口'), 'system')
  assert.equal(system('未识别到端口'), 'warning')
  assert.equal(system('串口连接成功'), 'success')
  assert.equal(system('任务状态：执行失败'), 'error')
})

test('示教回包按七通道关节坐标显示，原始回包仍保留', () => {
  const raw = 'R:12 TeachPoint OK -0.000 0.000 90.000 0.000 0.000 0.000 HAND:10.00 HAND_VALID:1 SEQ:1 MS:90 TEACH_MODE:DRAG'
  const display = terminalDisplay({ direction: 'rx', text: raw, transactionId: 12 })
  assert.equal(display.displayText, '>0.00,0.00,90.00,0.00,0.00,0.00,10.00')
  assert.equal(display.text, raw)
})

test('导出日志按最新记录倒序并保留终端格式', () => {
  const rows = [
    { id: 'old', text: '#OLD', direction: 'tx', at: '12:00:00.000', timestamp: 1, order: 1 },
    { id: 'new', text: 'Status OK', direction: 'rx', at: '12:00:01.000', timestamp: 2, order: 2 },
  ]
  assert.equal(terminalExportText(rows), '[12:00:01.000]<<< Status OK\n[12:00:00.000]>>> #OLD')
})
