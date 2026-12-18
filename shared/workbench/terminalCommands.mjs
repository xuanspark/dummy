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

// 只把明确的异常事件带出后台轮询，避免重复输出状态计数和节点明细。
export function terminalAlert(direction, text) {
  if (direction === 'tx') return
  if (direction === 'error' || /\b(?:Error|ERR|Failed|Replaced|NOT OK)\b(?![:=]\d)/i.test(text) ||
      /^(?:错误|故障|异常)[:：]|执行失败/.test(text)) return 'error'
  if (direction === 'warning' || direction === 'warn' || /\bWarn(?:ing)?\b(?![:=]\d)/i.test(text) ||
      /^(?:警告|告警|注意)[:：]/.test(text)) return 'warning'
}

function terminalLevel(direction, text) {
  if (direction === 'tx') return 'tx'
  const alert = terminalAlert(direction, text)
  if (alert) return alert
  if (direction === 'rx') {
    if (/^FAULT:(?!(?:none|unknown|0)\b)\S+|\bOFFLINE:1\b/i.test(text)) return 'error'
    if (/\b(?:has_offline|NL|WARN:1|PASSIVE:1|stalled=1)\b/i.test(text)) return 'warning'
    // 三种多行查询以 End 收尾，开头的 OK 仅表示开始返回数据。
    if (/^(?:Status|Online|GetLimit)\s+End\b/i.test(text)) return 'success'
    if (/^(?:Status|Online|GetLimit)\s+/i.test(text)) return 'rx'
    if (/^(?:[\w!#-]+\s+)?(?:OK|Done|Completed)\b/i.test(text)) return 'success'
  }
  if (/未识别到端口|暂不可用|待核对|已取消|请重新核对/.test(text)) return 'warning'
  if (direction === 'success' || /^(?:设备已确认指令完成|串口连接成功|离线交互完成|离线任务：完成)/.test(text) ||
      /^(?:任务状态：)?(?:执行|指令|操作|任务)?已?完成$/.test(text)) return 'success'
  return direction === 'rx' ? 'rx' : 'system'
}

export function terminalDisplay(row) {
  const envelope = row.direction === 'tx' ? /^T:(\d+) / : row.direction === 'rx' ? /^R:(\d+) / : null
  const match = envelope?.exec(row.text)
  // 仅剥离与事件事务号一致的协议封套；原始text与导出内容保持不变。
  const text = match && String(row.transactionId) === match[1] ? row.text.slice(match[0].length) : row.text
  const level = terminalLevel(row.direction, text)
  const marker = row.direction === 'tx' ? '>>>' : row.direction === 'rx' ? '<<<'
    : level === 'error' ? '!!!' : level === 'warning' ? '!' : '·'
  return { ...row, marker, displayText: text, level, error: level === 'error' }
}
