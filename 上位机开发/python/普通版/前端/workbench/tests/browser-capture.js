async () => {
  const nativeFetch = window.fetch
  const json = async path => {
    const response = await nativeFetch(path)
    if (!response.ok) throw new Error('模拟夹具读取失败：' + path)
    return response.json()
  }
  if (!window.socketQa || location.hostname !== '127.0.0.1') throw new Error('请通过本机模拟验收脚本执行')
  const health = await json('/api/health')
  if (health.runtime !== 'local_simulation') throw new Error('本脚本仅允许软件模拟')

  const query = selector => document.querySelector(selector)
  const waitFor = async (predicate, message) => {
    for (let i = 0; i < 150; i++) {
      if (await predicate()) return
      await new Promise(resolve => setTimeout(resolve, 50))
    }
    throw new Error(message)
  }
  const click = async text => {
    const button = () => [...document.querySelectorAll('button')].find(item => item.textContent.includes(text))
    await waitFor(() => button() && !button().disabled, '操作不可用：' + text)
    button().click()
  }
  const confirm = async () => {
    await waitFor(() => query('[role="dialog"]'), '未显示确认窗口')
    query('[role="dialog"] input[type="checkbox"]').click()
    await waitFor(() => query('.dialog-actions .accept:enabled'), '无法确认操作')
    query('.dialog-actions .accept').click()
    await waitFor(() => !query('[role="dialog"]'), '确认窗口未关闭')
  }
  const rowCount = () => document.querySelectorAll('.teaching-point-index').length
  const modes = []
  function checkOutsideTeaching() {
    if (query('.teaching-mode-group button:enabled')) throw new Error('未进入示教时不能切换模式')
    if (query('.teaching-save-group button:disabled, .teaching-playback-button:disabled, .teaching-mini-button:disabled, ' +
      '.teaching-point-actions button[title="执行点位"]:disabled, .teaching-copy-point:disabled, .teaching-add-row button:disabled, ' +
      '.teaching-column input:disabled, .teaching-playback-inline select:disabled')) {
      throw new Error('非示教状态下程序编辑或回放仍被锁定')
    }
  }
  let samples = 0
  let singleId
  let taskId
  let programId
  window.fetch = async (input, options) => {
    const path = new URL(input.url || input, location.href).pathname
    if (path === '/api/device/command') throw new Error('采点检查禁止发送设备指令')
    if (path === '/api/teach/mode') modes.push(JSON.parse(options.body).mode)
    if (path === '/api/settings') {
      return Response.json({ record_interval_ms: 60, still_threshold_deg: 0.2 })
    }
    const response = await nativeFetch(input, options)
    if (response.ok && path === '/api/teach/point') {
      // 软件模拟器静止不动。第一帧作为基准，随后仅在浏览器内模拟 J1 移动后停稳。
      const point = await response.json()
      if (++samples > 1) point.joints_deg[0] += 1
      return Response.json(point)
    }
    if (response.ok && options?.method === 'POST') {
      if (path === '/api/motion') singleId = (await response.clone().json()).task_id
      if (path === '/api/programs') programId = (await response.clone().json()).id
      if (path.endsWith('/run')) taskId = (await response.clone().json()).task_id
    }
    return response
  }
  try {
    await click('示教控制')
    await click('新建')
    await waitFor(() => rowCount() === 1, '新程序未提供初始点位')
    checkOutsideTeaching()
    await click('进入示教')
    await confirm()
    await click('拖动示教')
    await confirm()
    await waitFor(() => samples >= 6, '拖动示教未持续采样')
    if (rowCount() !== 2 || query('[name="point-2-hand"]').value !== '0') {
      throw new Error('移动停稳后应自动新增一个手爪开度为 0 的点位')
    }
    await click('退出示教')
    await confirm()
    await waitFor(() => query('.teaching-mode-group button:disabled') && query('.teaching-playback-button:enabled'), '未正常退出拖动示教')
    checkOutsideTeaching()
    await click('新增点位')
    await waitFor(() => rowCount() === 3, '编辑示教未新增第三个点位')
    await click('保存程序')
    await waitFor(() => programId && query('.teaching-playback-button:enabled'), '示教程序未保存')
    const program = await json('/api/programs/' + programId)
    const actions = program.points.map(point => point.hand_action)
    if (JSON.stringify(actions) !== '["none","percent","none"]') throw new Error('混合采点动作错误')
    if (program.points[1].hand_percent !== 0 || program.points[1].joints_deg[0] !== 1) {
      throw new Error('采点后未保留 J1 和手爪 0 目标')
    }

    query('[aria-label="执行第1点"]').click()
    await waitFor(() => query('[role="dialog"]'), '单点回放缺少确认')
    if (query('[role="dialog"]').textContent.includes('退出')) throw new Error('已退出时仍提示再次退出')
    await confirm()
    await waitFor(async () => singleId && (await json('/api/tasks/' + singleId)).state === 'succeeded', '退出示教后单点回放失败')
    await waitFor(() => query('.teaching-playback-button:enabled'), '单点完成后未恢复回放')
    const loops = query('[name="playback-loops"]')
    loops.value = '2'
    loops.dispatchEvent(new Event('input', { bubbles: true }))
    await click('回放程序')
    await confirm()
    await waitFor(() => taskId, '回放未提交任务')
    await waitFor(async () => (await json('/api/tasks/' + taskId)).state === 'succeeded', '程序回放未完成')
    await waitFor(() => query('[role="log"]').textContent.includes('执行完成'), '终端未显示回放完成')
    await waitFor(() => query('.teaching-playback-state')?.textContent.includes('已保存'), '回放完成后状态未恢复')
    if (query('.teaching-point-table tr.is-selected .teaching-point-index')?.textContent.trim() !== '01' ||
      query('[name="playback-start"]').value !== '0') {
      throw new Error('回放完成后未回到点位 0')
    }
    const task = await json('/api/tasks/' + taskId)
    if (task.state !== 'succeeded' || task.progress.completed_points !== 6) throw new Error('两轮回放未完成 6 点')
    if (modes.join() !== 'EDIT,DRAG,OFF') throw new Error('退出后回放不应再次切换示教模式')
    if (query('[role="log"]').textContent.includes('自动采点已停止')) throw new Error('退出示教误报采点异常')
    const result = {
      version: health.version, runtime: health.runtime, simulated_samples: samples,
      hand_actions: actions, zero_target: program.points[1].hand_percent,
      completed_points: task.progress.completed_points, task_state: task.state,
      mode_requests: modes, single_task_id: singleId,
      page_overflow: document.documentElement.scrollWidth > innerWidth,
      terminal_ratio: query('.terminal-panel').getBoundingClientRect().height /
        query('.workbench-shell').getBoundingClientRect().height,
    }
    window.workbenchQa = { override: null, waitFor, confirm, capture: result }
    return result
  } finally {
    window.fetch = nativeFetch
  }
}
