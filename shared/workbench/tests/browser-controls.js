async () => {
  const qa = window.workbenchQa
  if (!qa) throw new Error('请先执行采点页面检查')
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
  const waitFor = async (predicate, message) => {
    for (let i = 0; i < 120; i += 1) {
      if (await predicate()) return
      await pause(50)
    }
    throw new Error(message)
  }
  const buttons = () => [...document.querySelector('.connection-bar').querySelectorAll('button')]
  const button = code => buttons().find(item => item.querySelector('b')?.textContent === code)
  const statusName = () => document.querySelector('.robot-status b').textContent.trim()
  const dialog = () => document.querySelector('[role="dialog"]')
  const dialogButton = primary => dialog().querySelector(primary
    ? '.dialog-actions .button.primary'
    : '.dialog-actions .button:not(.primary)')
  const confirm = async () => {
    await waitFor(dialog, '未显示恢复确认窗口')
    dialog().querySelector('input[type="checkbox"]').click()
    await pause(30)
    dialogButton(true).click()
    await waitFor(() => !dialog(), '恢复确认窗口未关闭')
  }
  const controls = []
  let releaseHome
  window.fetch = async (input, options) => {
    const url = typeof input === 'string' ? input : input.url
    if (url === '/api/device/command' && qa.override) {
      // 注入设备状态时仅核对前端路由，不向任何设备提交指令。
      const payload = JSON.parse(options.body)
      controls.push(payload)
      if (payload.command === '!HOME') {
        await new Promise(resolve => { releaseHome = resolve })
      }
      return new Response(JSON.stringify({ message: '页面注入检查：未发送设备指令' }), {
        status: 200, headers: { 'Content-Type': 'application/json' },
      })
    }
    const response = await qa.nativeFetch(input, options)
    if (options?.method === 'POST') qa.calls.push({ url, body: options.body })
    if (url === '/api/status' && qa.override) {
      const actual = await response.json()
      return new Response(JSON.stringify({ ...actual, ...qa.override }), {
        status: 200, headers: { 'Content-Type': 'application/json' },
      })
    }
    return response
  }
  const base = {
    connected: true, simulation: false, enabled: true, fault: 'none', requires_review: false,
    teaching: false, active: true, active_task_id: null, queue: 1,
    nodes: Array.from({ length: 7 }, (_, index) => ({ id: index + 1, online: true })),
  }
  qa.override = { ...base, state: 'PAUSE_PENDING' }
  await waitFor(() => statusName() === '暂停请求处理中', '暂停处理中显示错误')
  if (!button('RESUME').disabled || !button('PAUSE').disabled) throw new Error('暂停未确认前不能恢复')
  if (![...document.querySelectorAll('button')].find(item => item.textContent.includes('运行程序')).disabled) {
    throw new Error('暂停处理中不应允许新回放')
  }
  qa.override = { ...base, state: 'PAUSED' }
  await waitFor(() => statusName() === '已暂停' && !button('RESUME').disabled, '未显示真实暂停状态')
  button('RESUME').click()
  await waitFor(dialog, '暂停恢复缺少确认')
  const pauseTitle = dialog().querySelector('h2').textContent
  dialogButton(false).click()
  await waitFor(() => !button('RESUME').disabled, '取消确认后恢复按钮未复原')
  if (controls.length) throw new Error('取消确认不应提交恢复指令')
  button('RESUME').click()
  await waitFor(dialog, '第二次恢复未显示确认')
  qa.override = { ...base, state: 'EMERGENCY_STOP', requires_review: true, active: false, queue: 0 }
  await waitFor(() => statusName() === '急停锁定', '急停被待核对或暂停覆盖')
  await confirm()
  await waitFor(() => document.querySelector('.feedback-toast')?.textContent.includes('设备状态已变化'), '状态变化未阻止旧恢复确认')
  if (controls.length) throw new Error('过期确认不应提交指令')
  await waitFor(() => !button('RESUME').disabled, '无残留急停不能独立恢复')
  if (!button('RESUME').textContent.includes('解除急停')) throw new Error('急停恢复按钮名称错误')
  button('RESUME').click()
  await waitFor(dialog, '解除急停缺少确认')
  const emergencyTitle = dialog().querySelector('h2').textContent
  await confirm()
  await waitFor(() => controls.length === 1, '未使用独立急停恢复指令')
  if (controls[0].command !== '!RESUME') throw new Error('解除急停路由错误')
  qa.override = { ...base, state: 'EMERGENCY_STOP', requires_review: true, active: false, queue: 2 }
  await pause(900)
  if (!button('RESUME').disabled) throw new Error('急停有残留队列时不能恢复')

  // 模拟一个尚未完成的 HOME 请求，验证普通操作忙碌时仍可暂停、恢复和急停。
  qa.override = { ...base, state: 'NORMAL' }
  await waitFor(() => !button('PAUSE').disabled, '未准备好HOME控制检查')
  const terminal = document.querySelector('[aria-label="终端命令"]')
  terminal.value = '!HOME'
  terminal.dispatchEvent(new Event('input', { bubbles: true }))
  await pause(30)
  terminal.closest('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  await confirm()
  await waitFor(() => releaseHome, '未进入HOME等待')
  const commandCount = controls.length
  try {
    button('PAUSE').click()
    await waitFor(() => controls.length === commandCount + 1, 'HOME等待期间暂停被忙碌状态挡住')
    qa.override = { ...base, state: 'PAUSED' }
    await waitFor(() => statusName() === '已暂停' && !button('RESUME').disabled, 'HOME未反馈暂停')
    button('RESUME').click()
    await confirm()
    await waitFor(() => controls.length === commandCount + 2, 'HOME等待期间恢复被忙碌状态挡住')
    button('E-STOP').click()
    await waitFor(() => controls.length === commandCount + 3, 'HOME等待期间急停被挡住')
    const sequence = controls.slice(commandCount).map(item => item.command)
    if (JSON.stringify(sequence) !== '["!PAUSE","!RESUME","!STOP"]') throw new Error('HOME控制路由错误')
  } finally {
    releaseHome()
  }
  qa.override = null
  await waitFor(() => statusName() === '已使能 · 就绪', '未恢复真实模拟状态')
  const response = await qa.nativeFetch('/api/motion', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ joints_deg: [0, 0, 90, 0, 0, 0], hand_action: 'none', dwell_ms: 10000 }),
  })
  const task = await response.json()
  if (!task.task_id) throw new Error('未创建模拟控制任务')
  await waitFor(() => !button('PAUSE').disabled, '活动任务未启用暂停')
  button('PAUSE').click()
  await waitFor(() => statusName() === '已暂停', '调度暂停未反馈到页面')
  button('RESUME').click()
  await confirm()
  await waitFor(() => statusName() !== '已暂停', '任务未继续')
  button('E-STOP').click()
  await waitFor(async () => {
    const actual = await (await qa.nativeFetch(`/api/tasks/${task.task_id}`)).json()
    return actual.state === 'stopped'
  }, '模拟停止错误地走入串口接口')
  window.fetch = qa.nativeFetch
  const result = {
    pending_blocks_resume: true, paused_confirmation: pauseTitle,
    emergency_confirmation: emergencyTitle, canceled_confirmation_sent_nothing: true,
    changed_state_blocks_stale_confirmation: true, injected_recovery_commands: controls,
    residual_queue_blocks_recovery: true, simulation_pause_resume_stop: 'passed',
    home_wait_allows_pause_resume_stop: true,
    requests: qa.calls.filter(call => call.url.includes('/control')),
    restored_to_native_fetch: true,
  }
  qa.controls = result
  return result
}
