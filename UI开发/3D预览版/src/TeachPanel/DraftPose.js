// 只计算表格的开度提示。保持开度的旧点位不能被改写为闭合指令。
export function handFields(rows, opening) {
  return rows.map(point => {
    if (point.hand_action === 'open') opening = 100
    if (point.hand_action === 'close') opening = 0
    if (point.hand_action === 'percent') opening = point.hand_percent
    return Number.isFinite(opening) ? String(Number(opening.toFixed(1))) : '保持'
  })
}
