import { terminalAlert } from './terminalCommands.mjs'

// 串口会话与序号识别事件；相同文本的不同事务仍是不同的真实记录。
function stripNoticeEnvelope(text) {
  return String(text ?? '').replace(/^(?:[TR]:\d+\s+)+/, '').trim()
}

function isSuppressedNotice(text) {
  const value = stripNoticeEnvelope(text)
  return value === '\u8bbe\u5907\u5df2\u786e\u8ba4\u6307\u4ee4\u5b8c\u6210' ||
    value.startsWith('\u4e32\u53e3\u8fde\u63a5\u6210\u529f') ||
    value === '\u56de\u653e\u4efb\u52a1\u5df2\u63d0\u4ea4' ||
    /^\u4efb\u52a1\u72b6\u6001\uff1a(?:\u7b49\u5f85\u6267\u884c|\u8fd0\u884c\u4e2d|\u70b9\u4f4d\u505c\u7559|\u5df2\u6682\u505c|\u6267\u884c\u5b8c\u6210|\u6267\u884c\u5931\u8d25|\u5df2\u505c\u6b62|\u5df2\u53d6\u6d88|\u4e2d\u65ad\u5f85\u6838\u5bf9)$/.test(value) ||
    /^(?:\u5df2\u8fdb\u5165|\u5df2\u9000\u51fa|\u5df2\u5207\u6362\u81f3)\u793a\u6559/.test(value) ||
    value === '\u7a0b\u5e8f\u4e0e\u70b9\u4f4d\u5df2\u4fdd\u5b58' ||
    value === '\u5df2\u5220\u9664\u793a\u6559\u7a0b\u5e8f' ||
    value.startsWith('\u5df2\u5bfc\u5165\u5e76\u4fdd\u5b58\u7a0b\u5e8f') ||
    value.startsWith('\u5df2\u4fdd\u5b58\u5e76\u63d0\u4ea4\u4f11\u606f\u6307\u4ee4')
}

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
    if (isSuppressedNotice(text)) return
    append([row(text, direction, at)])
  }

  function receive(entries, { sessionId = 'legacy' } = {}) {
    let position = positions.get(sessionId) || 0
    const accepted = []
    for (const entry of [...entries].sort((left, right) => left.seq - right.seq)) {
      if (!Number.isSafeInteger(entry.seq) || entry.seq <= position) continue
      position = entry.seq
      if (isSuppressedNotice(entry.text)) continue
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
