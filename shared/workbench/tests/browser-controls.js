async () => {
  const qa = window.workbenchQa
  if (!window.socketQa || location.hostname !== '127.0.0.1' || qa?.capture?.runtime !== 'local_simulation') {
    throw new Error('请先执行本机软件模拟采点检查')
  }
  const { waitFor, confirm } = qa
  const nativeFetch = window.fetch
  const health = await (await nativeFetch('/api/health')).json()
  if (health.runtime !== 'local_simulation') throw new Error('控制检查仅允许软件模拟')
  const button = code => document.querySelector('.toolbar-button--' + code)
  const statusName = () => document.querySelector('.toolbar-status-card:last-child .toolbar-status-value').textContent.trim()
  const dialog = () => document.querySelector('[role="dialog"]')
  const controls = []
  const requests = []
  let releaseHome
  window.fetch = async (input, options) => {
    const url = new URL(input.url || input, location.href).pathname
    if (url === '/api/device/command') {
      // 所有设备指令只核对前端路由，不转发给后端。
      const payload = JSON.parse(options.body)
      controls.push(payload)
      if (payload.command === '!HOME') await new Promise(resolve => { releaseHome = resolve })
      return Response.json({ message: '页面注入检查：未发送设备指令' })
    }
    if (url.endsWith('/control')) requests.push({ url, ...JSON.parse(options.body) })
    const response = await nativeFetch(input, options)
    if (url === '/api/status' && qa.override) {
      return Response.json({ ...await response.json(), ...qa.override })
    }
    return response
  }
  const base = {
    connected: true, simulation: false, enabled: true, fault: 'none', requires_review: false,
    teaching: false, active: true, active_task_id: null, queue: 1,
    nodes: Array.from({ length: 7 }, (_, index) => ({ id: index + 1, online: true, age_ms: 1 })),
  }
  try {
    qa.override = { ...base, state: 'PAUSE_PENDING' }
    await waitFor(() => statusName() === '暂停中', '暂停处理中显示错误')
    if (button('resume').disabled || button('pause').disabled || button('stop').disabled) throw new Error('暂停请求期间控制按钮不应禁用')
    if (!document.querySelector('.teaching-playback-button').disabled) throw new Error('暂停处理中不应允许新回放')

    qa.override = { ...base, state: 'PAUSED' }
    await waitFor(() => statusName() === '暂停' && !button('resume').disabled, '未显示真实暂停状态')
    button('resume').click()
    await waitFor(dialog, '暂停恢复缺少确认')
    const pauseTitle = dialog().querySelector('h2').textContent
    dialog().querySelector('.dialog-actions button:not(.stop):not(.accept)').click()
    await waitFor(() => !button('resume').disabled, '取消确认后恢复按钮未复原')
    if (controls.length) throw new Error('取消确认不应提交恢复指令')
    button('resume').click()
    await waitFor(dialog, '第二次恢复未显示确认')
    base.log_session_id = 'new-session'
    qa.override = { ...base, state: 'PAUSED' }
    await waitFor(() => !dialog() && !button('resume').disabled, '串口会话变更未取消旧确认')
    if (controls.length) throw new Error('旧会话的确认不应提交到新设备')
    button('resume').click()
    await waitFor(dialog, '新会话未要求重新确认')
    qa.override = { ...base, state: 'EMERGENCY_STOP', requires_review: true, active: false, queue: 0 }
    await waitFor(() => statusName() === '急停', '急停被待核对或暂停覆盖')
    await confirm()
    await waitFor(() => document.querySelector('[role="log"]').textContent.includes('设备状态已变化'), '状态变化未阻止旧恢复确认')
    if (controls.length) throw new Error('过期确认不应提交指令')
    await waitFor(() => !button('resume').disabled, '急停状态恢复按钮不可用')
    if (!button('resume').textContent.includes('解除急停')) throw new Error('急停恢复按钮名称错误')
    button('resume').click()
    await waitFor(dialog, '解除急停缺少确认')
    const emergencyTitle = dialog().querySelector('h2').textContent
    if (pauseTitle === emergencyTitle) throw new Error('急停与暂停的恢复确认未区分')
    await confirm()
    await waitFor(() => controls.length === 1 && !button('resume').disabled, '未完成独立急停恢复')
    if (controls[0].command !== '!RESUME') throw new Error('解除急停路由错误')
    qa.override = { ...qa.override, queue: 2 }
    await waitFor(() => !button('resume').disabled, '急停有残留队列时恢复按钮被禁用')

    // 普通请求等待期间仍应允许独立提交暂停、恢复和急停。
    qa.override = { ...base, state: 'NORMAL', active: false, queue: 0 }
    await waitFor(() => statusName() === '使能', '未准备好 HOME 控制检查')
    const terminal = document.querySelector('[aria-label="终端命令"]')
    terminal.value = '!HOME'
    terminal.dispatchEvent(new Event('input', { bubbles: true }))
    await waitFor(() => terminal.form.querySelector('[type="submit"]:enabled'), '终端命令不可提交')
    terminal.form.requestSubmit()
    await confirm()
    await waitFor(() => releaseHome, '未进入 HOME 等待')
    qa.override = { ...base, state: 'NORMAL' }
    await waitFor(() => !button('pause').disabled, 'HOME 运动中未开放暂停')
    const count = controls.length
    button('pause').click()
    await waitFor(() => controls.length === count + 1, 'HOME 等待期间暂停被挡住')
    qa.override = { ...base, state: 'PAUSED' }
    await waitFor(() => statusName() === '暂停' && !button('resume').disabled, 'HOME 未反馈暂停')
    button('resume').click()
    await confirm()
    await waitFor(() => controls.length === count + 2, 'HOME 等待期间恢复被挡住')
    button('stop').click()
    await waitFor(() => controls.length === count + 3, 'HOME 等待期间急停被挡住')
    const sequence = controls.slice(count).map(item => item.command)
    if (JSON.stringify(sequence) !== '["!PAUSE","!RESUME","!STOP"]') throw new Error('HOME 控制路由错误')
    releaseHome()
    releaseHome = null
    qa.override = null

    await waitFor(() => statusName() === '使能', '未恢复模拟状态')
    const response = await nativeFetch('/api/motion', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ joints_deg: [0, 0, 90, 0, 0, 0], hand_action: 'none', dwell_ms: 10000 }),
    })
    const task = await response.json()
    if (!task.task_id) throw new Error('未创建模拟控制任务')
    await waitFor(() => !button('pause').disabled, '活动任务未启用暂停')
    button('pause').click()
    await waitFor(() => statusName() === '暂停' && !button('resume').disabled, '调度暂停未反馈到页面')
    button('resume').click()
    await confirm()
    await waitFor(() => statusName() === '工作', '任务未继续')
    button('stop').click()
    await waitFor(async () => {
      const actual = await (await nativeFetch('/api/tasks/' + task.task_id)).json()
      return actual.state === 'stopped'
    }, '模拟停止未完成')
    if (controls.length !== count + 3 || requests.map(item => item.command).join() !== 'pause,resume,stop') {
      throw new Error('模拟控制未全部经过任务接口')
    }
    return {
      pending_blocks_resume: true, paused_confirmation: pauseTitle,
      emergency_confirmation: emergencyTitle, canceled_confirmation_sent_nothing: true,
      changed_state_blocks_stale_confirmation: true, changed_session_cancels_dialog: true,
      injected_recovery_commands: controls,
      residual_queue_blocks_recovery: true, simulation_pause_resume_stop: 'passed',
      home_wait_allows_pause_resume_stop: true, requests,
    }
  } finally {
    releaseHome?.()
    qa.override = null
    window.fetch = nativeFetch
  }
}
