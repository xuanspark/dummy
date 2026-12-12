async () => {
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
  const waitFor = async (predicate, message) => {
    for (let i = 0; i < 100; i += 1) {
      if (predicate()) return
      await pause(50)
    }
    throw new Error(message)
  }
  const click = text => {
    const button = [...document.querySelectorAll('button')].find(item => item.textContent.includes(text))
    if (!button || button.disabled) throw new Error(`操作不可用：${text}`)
    button.click()
  }
  const confirm = async () => {
    await waitFor(() => document.querySelector('[role="dialog"]'), '未显示确认窗口')
    document.querySelector('[role="dialog"] input[type="checkbox"]').click()
    await pause(30)
    document.querySelector('[role="dialog"] button.primary').click()
    await waitFor(() => !document.querySelector('[role="dialog"]'), '确认窗口未关闭')
  }
  const health = await (await fetch('/api/health')).json()
  if (health.runtime !== 'local_simulation') throw new Error('本脚本仅允许软件模拟')
  const nativeFetch = window.fetch.bind(window)
  window.workbenchQa = { calls: [], override: null, nativeFetch }
  window.fetch = async (input, options) => {
    const url = typeof input === 'string' ? input : input.url
    const entry = { url, method: options?.method || 'GET', body: options?.body }
    if (entry.method !== 'GET') window.workbenchQa.calls.push(entry)
    const response = await nativeFetch(input, options)
    if (url === '/api/status' && window.workbenchQa.override) {
      const status = await response.json()
      return new Response(JSON.stringify({ ...status, ...window.workbenchQa.override }), {
        status: 200, headers: { 'Content-Type': 'application/json' },
      })
    }
    return response
  }
  click('示教控制')
  await waitFor(() => document.querySelector('.teach-toolbar'), '示教页未打开')
  click('拖动示教')
  await waitFor(() => document.querySelector('[aria-label="同时采集手爪开度"]'), '缺少手爪采集选择')
  const checkbox = () => document.querySelector('[aria-label="同时采集手爪开度"]')
  if (!checkbox().checked) throw new Error('手爪应默认勾选采集')
  click('进入示教')
  await confirm()
  await waitFor(() => document.querySelector('.teach-mode').textContent.includes('拖动示教中'), '未进入示教状态')
  for (const [index, selected] of [false, true, false].entries()) {
    await waitFor(() => !checkbox().disabled, '采点操作未结束')
    if (checkbox().checked !== selected) checkbox().click()
    await pause(30)
    click('记录当前位置')
    await waitFor(() => document.querySelectorAll('.point-table tbody tr').length === index + 1, '采点未保存')
  }
  const programs = await (await nativeFetch('/api/programs')).json()
  const program = await (await nativeFetch(`/api/programs/${programs[0].id}`)).json()
  const actions = program.points.map(point => point.hand_action)
  if (JSON.stringify(actions) !== '["none","percent","none"]') throw new Error('混合采点动作错误')
  if (program.points[1].hand_percent !== 0) throw new Error('0目标未保留')
  await nativeFetch('/api/teach/mode', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled: false }),
  })
  await waitFor(() => !document.querySelector('.teach-mode').textContent.includes('拖动示教中'), '未退出模拟示教')
  await waitFor(() => ![...document.querySelectorAll('button')].find(item => item.textContent.includes('运行程序')).disabled, '回放按钮未启用')
  click('运行程序')
  await confirm()
  await waitFor(() => document.querySelector('.playback-bar').textContent.includes('执行完成'), '混合程序未回放完成')
  const tasks = await (await nativeFetch('/api/tasks')).json()
  const task = await (await nativeFetch(`/api/tasks/${tasks[0].id}`)).json()
  if (task.state !== 'succeeded' || task.progress.completed_points !== 6) throw new Error('两轮回放未完成6点')
  const result = {
    version: health.version, runtime: health.runtime, default_include_hand: true,
    record_requests: window.workbenchQa.calls.filter(call => call.url.includes('/record')),
    hand_actions: actions, zero_target: program.points[1].hand_percent,
    completed_points: task.progress.completed_points, task_state: task.state,
    page_overflow: document.documentElement.scrollWidth > innerWidth,
    terminal_ratio: document.querySelector('.terminal-panel').getBoundingClientRect().height /
      document.querySelector('.workspace-body').getBoundingClientRect().height,
  }
  window.workbenchQa.capture = result
  return result
}
