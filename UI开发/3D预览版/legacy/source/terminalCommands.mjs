// 只补全后端已公开的命令，补全本身不发送设备指令。
export function completeCommand(value, commands) {
  const prefix = value.trimStart().toUpperCase()
  if (!prefix || /\s/.test(prefix)) return { value, matches: [] }
  const matches = commands.filter(item => item.name.startsWith(prefix))
  if (matches.length === 1) return { value: matches[0].name, matches }
  if (!matches.length) return { value, matches }
  let common = matches[0].name
  while (!matches.every(item => item.name.startsWith(common))) common = common.slice(0, -1)
  return { value: common, matches }
}

export function createCommandHistory(limit = 100) {
  const entries = []
  let index = 0
  let draft = ''

  function push(value) {
    const command = value.trim()
    if (!command) return
    if (entries.at(-1) !== command) entries.push(command)
    if (entries.length > limit) entries.shift()
    index = entries.length
    draft = ''
  }

  function recall(step, currentValue = '') {
    if (!entries.length) return currentValue
    if (index === entries.length && step < 0) draft = currentValue
    index = Math.max(0, Math.min(entries.length, index + step))
    return index === entries.length ? draft : entries[index]
  }

  return { push, recall, size: () => entries.length }
}

export function terminalDisplay(row) {
  const markers = { tx: '>>>', rx: '<<<', error: '!!!', system: '·' }
  const envelope = row.direction === 'tx' ? /^T:(\d+) / : row.direction === 'rx' ? /^R:(\d+) / : null
  const match = envelope?.exec(row.text)
  // 仅剥离与事件事务号一致的协议封套；原始text与导出内容保持不变。
  const text = match && String(row.transactionId) === match[1] ? row.text.slice(match[0].length) : row.text
  return { ...row, marker: markers[row.direction] || '·', displayText: text,
    error: row.direction === 'error' || (row.direction === 'rx' && /\bError:/.test(text)) }
}
