export async function request(path, method = 'GET', body) {
  const response = await fetch(`/api${path}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(path.includes('/device/') ? 105000 : 15000),
  })
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('后端服务不可用，请检查服务是否已启动')
  }
  const result = await response.json()
  if (!response.ok) {
    throw new Error(typeof result.detail === 'string' ? result.detail : '输入不符合要求，请检查数值及范围')
  }
  return result
}

export const jointLimits = [[-170, 170], [-75, 90], [35, 180], [-180, 180], [-100, 100], [-180, 180]]
export const home = [0, 0, 90, 0, 0, 0]
export const taskNames = {
  accepted: '等待执行', running: '运行中', dwelling: '点位停留', paused: '已暂停',
  succeeded: '执行完成', failed: '执行失败', stopped: '已停止', canceled: '已取消', interrupted: '中断待核对',
}

export function newPoint() {
  return { joints_deg: [...home], hand_action: 'none', hand_percent: 0, speed: 5, dwell_ms: 0, time_ms: 0, kind: 'edit', note: '' }
}
