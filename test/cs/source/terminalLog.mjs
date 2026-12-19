import { terminalAlert } from './terminalCommands.mjs'

function isHiddenSystemNotice(text) {
  return text === '设备已确认指令完成' || text.startsWith('串口连接成功')
}

// 串口会话与序号识别事件；相同文本的不同事务仍是不同的真实记录。
export function createTerminalLog({ getRows, setRows, now = Date.now, limit = 600 }) {
  let sequence = 0
  const positions = new Map()

  function row(text, direction, at, fields = {}) {
    const parsed = typeof at === 'string' ? Date.parse(at) : Number.NaN
    const timestamp = Number.isFinite(parsed) ? parsed : now()
    const date = new Date(timestamp)
    const order = ++sequence
    return {
      id: `local:${order}`, text, direction, timestamp, order,
      at: `${date.toLocaleTimeString('zh-CN', { hour12: false })}.${String(date.getMilliseconds()).padStart(3, '0')}`,
      ...fields,
    }
  }

  function append(entries) {
    if (!entries.length) return
    const merged = [...getRows(), ...entries].sort((left, right) =>
      left.timestamp - right.timestamp || left.order - right.order)
    setRows(merged.slice(-limit))
  }

  function log(text, direction = 'system', at) {
    if (direction === 'system' && isHiddenSystemNotice(text)) return
    append([row(text, direction, at)])
  }

  function receive(entries, { sessionId = 'legacy' } = {}) {
    let position = positions.get(sessionId) || 0
    const accepted = []
    for (const entry of [...entries].sort((left, right) => left.seq - right.seq)) {
      if (!Number.isSafeInteger(entry.seq) || entry.seq <= position) continue
      position = entry.seq
      if (entry.source === 'poll' && !terminalAlert(entry.direction, entry.text)) continue
      accepted.push(row(entry.text, entry.direction, entry.at, {
        id: `${sessionId}:${entry.seq}`, sessionId, seq: entry.seq,
        source: entry.source, transactionId: entry.transaction_id,
      }))
    }
    positions.set(sessionId, position)
    if (positions.size > 16) positions.delete(positions.keys().next().value)
    append(accepted)
  }

  // 只清空可见记录，已接受的游标不回退，迟到的旧记录不能再次出现。
  return { log, receive, clear: () => setRows([]) }
}
