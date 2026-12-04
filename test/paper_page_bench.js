// 用浏览器同一单调时钟记录HTTP查询到终端呈现的时间，不混用设备时钟。
(async () => {
  const root = document.querySelector('.terminal-output')
  const rows = []
  for (let index = 1; index <= 30; index += 1) {
    const observations = []
    const observer = new MutationObserver(() => {
      observations.push({ at: performance.now(), text: root.textContent })
    })
    observer.observe(root, { childList: true, subtree: true, characterData: true })
    const started = performance.now()
    const response = await fetch('/api/device/command', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ command: '#GETJPOS', confirmed: false })
    })
    const value = await response.json()
    const received = performance.now()
    const marker = `R:${value.id} GetJPos OK`
    const deadline = performance.now() + 4000
    while (!observations.some(item => item.text.includes(marker)) && performance.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 10))
    }
    observer.disconnect()
    const observation = observations.find(item => item.text.includes(marker))
    rows.push({
      sample: index,
      at: new Date().toISOString(),
      command: '#GETJPOS',
      request_id: value.id,
      http_status: response.status,
      command_started_ms: started,
      http_received_ms: received,
      terminal_rendered_ms: observation?.at ?? null,
      http_response_ms: received - started,
      request_to_terminal_ms: observation ? observation.at - started : null,
      response_to_terminal_ms: observation ? observation.at - received : null,
      passed: response.ok && !!observation,
      definition: '浏览器发起只读查询至终端呈现同事务响应；不等于机械状态变化至页面延迟'
    })
    if (!response.ok || !observation) break
  }
  window.paperPageSamples = rows
  return rows
})()
