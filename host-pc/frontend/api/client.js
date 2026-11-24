export async function request(path, method = 'GET', body) {
  const response = await fetch(`/api${path}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(12000),
  })
  const result = await response.json()
  if (!response.ok) {
    const detail = typeof result.detail === 'string' ? result.detail : '参数不符合要求，请检查输入值和范围'
    const error = new Error(detail)
    error.status = response.status
    throw error
  }
  return result
}
