import assert from 'node:assert/strict'
import test from 'node:test'
import { completeCommand, createCommandHistory, terminalDisplay } from '../terminalCommands.mjs'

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
