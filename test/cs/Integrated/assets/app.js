/* 本地界面演示：不打开串口，不调用设备接口。 */
(() => {
  const U = window.UI
  const integrated = window.IntegratedPreview
  let variant = Number(document.body.dataset.variant)
  let page = document.body.dataset.page
  const theme = U.styles[variant - 1]
  const pages = [
    { id: 'BasicSettings', name: integrated ? '基础控制' : '基础信息配置', icon: 'sliders', subtitle: '状态查询、节点参数与设备维护' },
    { id: 'MotionControl', name: '运动控制', icon: 'arm', subtitle: '设备操作、手爪与六轴关节控制' },
    { id: 'Teach', name: '示教控制', icon: 'layers', subtitle: '程序管理、点位编辑与动作执行' },
  ]
  const current = pages.find((item) => item.id === page)
  const storageKey = integrated ? 't3-integrated-v2' : `t3-design-v2-${variant}`
  const defaultPoint = (index = 0) => ({ joints: [index * 12, 0, 90 - index * 5, 0, 0, 0], hand: index === 1 ? 80 : 20, duration: 2.5 })
  const validPoint = (point) => point && Array.isArray(point.joints) && point.joints.length === 6 &&
    point.joints.every((value, index) => Number.isFinite(value) && value >= U.limits[index][0] && value <= U.limits[index][1]) &&
    Number.isFinite(point.hand) && point.hand >= 0 && point.hand <= 100 && Number.isFinite(point.duration) && point.duration >= .1 && point.duration <= 60
  const validPrograms = (items) => Array.isArray(items) && items.length && items.every((item) => item &&
    typeof item.name === 'string' && item.name.trim() && Array.isArray(item.points) && item.points.length && item.points.every(validPoint))
  let saved
  try { saved = JSON.parse(localStorage.getItem(storageKey)) } catch { saved = null }
  const state = {
    variant, page, connected: true, teaching: false, teachMode: 'none', paused: false, playing: false, loop: false,
    estop: false, finished: false,
    joints: [0, 0, 90, 0, 0, 0], target: [0, 0, 90, 0, 0, 0], hand: 50,
    programIndex: 0, pointIndex: 0, dirty: false,
    programs: validPrograms(saved) ? saved : [
      { name: '示教 1 · 工件拾取', points: [defaultPoint(), defaultPoint(1), defaultPoint(2)] },
      { name: '示教 2 · 工作台往返', points: [defaultPoint(), defaultPoint(1)] },
      { name: '示教 3 · 姿态校准', points: [defaultPoint()] },
      { name: '示教 4 · 工件放置', points: [defaultPoint(), defaultPoint(1)] },
      { name: '示教 5 · 末端定位', points: [defaultPoint(), defaultPoint(2)] },
      { name: '示教 6 · 生产循环', points: [defaultPoint(), defaultPoint(1), defaultPoint(2)] },
      { name: '示教 7 · 安全回位', points: [defaultPoint()] },
      { name: '示教 8 · 设备校验', points: [defaultPoint(), defaultPoint(1)] },
    ],
  }
  let playbackTimer
  let toastTimer
  const nav = pages.map((item) => `<a class="nav-item ${item.id === page ? 'active' : ''}" data-view="${item.id}" ${item.id === page ? 'aria-current="page"' : ''} href="${integrated ? '#' + item.id : '../' + item.id + '/v' + variant + '.html'}">${U.icon(item.icon)}${item.name}</a>`).join('')
  const versions = U.styles.map((item, index) => `<a href="v${index + 1}.html" class="${index + 1 === variant ? 'active' : ''}"><small>0${index + 1}</small>${item.name}</a>`).join('')
  const switcher = integrated
    ? `<div class="design-switcher"><a href="#BasicSettings">${U.icon('grid')} 基础控制</a><span class="integration-status">整合预览 · 布局优化中</span><span>v2.5.13</span></div>`
    : `<div class="design-switcher"><a href="../index.html">${U.icon('grid')} 方案总览</a><div>${versions}</div><span>v2.2.1 · ${page === 'Teach' ? '790 × 535' : '883 × 831'}</span></div>`
  document.querySelector('#app').innerHTML = `
    <div class="workbench">
    ${switcher}
    <header class="app-header"><a class="brand" href="#BasicSettings"><span class="brand-mark">${U.icon('arm')}</span><b>T3</b><span>机械臂控制台</span></a><nav>${nav}</nav><span class="edition-chip">普通版 <i></i> 本地演示</span></header>
    <main>
      <div class="page-heading"><div><h1>${current.name}</h1><span>${current.subtitle}</span></div><span class="theme-label">${integrated ? '整合预览' : theme.name}<small>${integrated ? '布局优化中' : '方案 0' + variant}</small></span></div>
      <section class="connection-bar" aria-label="连接与快捷控制">
        <label class="connection-field cmd-field port-field"><span class="cmd-field-label"><b>PORT</b><span>端口</span></span><select aria-label="端口"><option>COM3</option><option>COM4</option><option>COM5</option></select></label>
        <label class="connection-field cmd-field baud-field"><span class="cmd-field-label"><b>BAUD</b><span>波特率</span></span><select aria-label="波特率"><option>115200</option><option>57600</option><option>38400</option></select></label>
        <div class="connection-field"><span>连接</span>${U.button('断开', 'connect', 'plug', 'soft')}</div>
        <div class="connection-field"><span>急停</span>${U.quick('E-STOP', '急停', 'estop', 'red')}</div>
        <div class="connection-field"><span>暂停</span>${U.quick('PAUSE', '暂停', 'pause', 'orange')}</div>
        <div class="connection-field"><span>恢复</span>${U.quick('RESUME', '恢复', 'resume', 'teal')}</div>
        <div class="connection-field connection-status"><span>连接状态</span><b><i class="status-dot"></i><span data-connection>已连接</span></b></div>
        <div class="connection-field robot-status"><span>机械臂状态</span><b><i class="status-dot robot-dot"></i><span data-robot-state>待机</span></b></div>
      </section>
      <div id="page-content">${window.PreviewPage.render(state)}</div>
      <section class="console-panel">
        <div class="console-heading"><span>${U.icon('terminal')} 终端 · 信息显示 <small>指令与返回信息</small></span><div><button class="text-button" data-action="clear-log">清空</button>${integrated ? '' : `<button class="text-button" data-action="toggle-console" aria-expanded="${page !== 'Teach'}">${page === 'Teach' ? '展开' : '收起'}</button>`}</div></div>
        <div class="console-lines" role="log" aria-live="polite"><p><time>就绪</time><span class="log-kind">系统</span><span>本地预览已准备就绪，未连接真实设备。</span></p></div>
        <form class="console-form"><span>›</span><input aria-label="终端命令" placeholder="输入命令，例如 #STATUS"><button type="submit" class="button soft">发送 ${U.icon('arrow')}</button></form>
      </section>
      <footer><span>${integrated ? 'T3 · 整合预览 / v2.5.13' : 'T3 · ' + theme.name + ' / ' + theme.detail}</span><span>本地交互预览 · 未连接真实设备</span></footer>
    </main>
    </div>
    <div class="toast" role="status"></div>`
  if (page === 'Teach' && !integrated) document.querySelector('.console-panel').classList.add('collapsed')
  if (new URLSearchParams(location.search).has('thumbnail')) document.body.classList.add('thumbnail')
  const program = () => state.programs[state.programIndex]
  const text = (id) => document.getElementById(id)?.value || ''
  const number = (id) => Number(document.getElementById(id)?.value)
  const validInputs = (container) => container && [...container.querySelectorAll('input[type="number"]:not(:disabled)')].every((input) => input.reportValidity())
  /* 机械臂状态由指令与实际执行情况自然推导，不做特殊流程。 */
  const robotStatus = () => {
    if (state.estop) return '急停'
    if (state.paused) return '暂停'
    if (state.teaching || state.teachMode === 'edit') return '示教模式'
    if (state.playing) return '工作中'
    if (state.finished) return '工作结束'
    return '待机'
  }
  const syncStatus = () => {
    document.querySelector('[data-robot-state]').textContent = robotStatus()
    document.querySelector('[data-connection]').textContent = state.connected ? '已连接' : '未连接'
    document.querySelector('.robot-status').classList.toggle('offline', !state.connected)
    document.querySelector('.robot-status').classList.toggle('estop', state.estop)
    const connectButton = document.querySelector('[data-action="connect"]')
    if (connectButton) {
      connectButton.querySelector('span').textContent = state.connected ? '断开' : '连接'
      connectButton.classList.toggle('can-connect', !state.connected)
    }
    const estopButton = document.querySelector('[data-action="estop"]')
    if (estopButton) estopButton.classList.toggle('is-active', state.estop)
    document.querySelectorAll('[data-current]').forEach((element) => {
      element.textContent = state.joints[Number(element.dataset.current)].toFixed(1) + '°'
    })
    const playback = document.querySelector('[data-playback-state]')
    if (playback) playback.textContent = state.playing ? state.paused ? '已暂停' : '运行中' : '待执行'
  }
  const arrange = () => {
    if (page === 'MotionControl' && (variant === 3 || variant === 4)) {
      const hand = document.createElement('section')
      hand.className = 'panel hand-panel'
      hand.innerHTML = U.heading('03', '手爪控制', 'J7')
      hand.append(document.querySelector('.hand-control-line'))
      const layout = document.querySelector('.motion-layout')
      layout.insertBefore(hand, layout.querySelector('.motion-actions'))
    }
  }
  arrange()
  const fitCanvas = () => {
    if (!integrated) return
    const host = document.querySelector('#app')
    if (!host) return
    const style = getComputedStyle(host)
    const available = {
      width: host.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
      height: host.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom),
    }
    // 三页使用同一缩放基准，切换页面时保持一致的可视宽度。
    const scale = Math.min(1, available.width / 790, available.height / 535)
    document.documentElement.style.setProperty('--fit-scale', String(Math.max(0.2, scale)))
  }
  fitCanvas()
  window.addEventListener('resize', fitCanvas)
  const closeCenterPopups = () => {
    document.querySelectorAll('.cselect-pop.open').forEach((pop) => {
      pop.classList.remove('open')
      pop.closest('.cselect')?.querySelector('.cselect-overlay')?.setAttribute('aria-expanded', 'false')
    })
  }
  const initCenterPopups = () => {
    document.querySelectorAll('#app select').forEach((select) => {
      if (select.dataset.popupReady) return
      select.dataset.popupReady = '1'
      select.tabIndex = -1
      const wrap = document.createElement('span')
      wrap.className = 'cselect'
      if (select.hasAttribute('data-popup-up')) wrap.dataset.popupUp = '1'
      const overlay = document.createElement('button')
      overlay.type = 'button'
      overlay.className = 'cselect-overlay'
      overlay.setAttribute('aria-haspopup', 'listbox')
      overlay.setAttribute('aria-expanded', 'false')
      if (select.getAttribute('aria-label')) overlay.setAttribute('aria-label', select.getAttribute('aria-label'))
      const pop = document.createElement('span')
      pop.className = 'cselect-pop'
      pop.setAttribute('role', 'listbox')
      ;[...select.options].forEach((opt) => {
        const item = document.createElement('button')
        item.type = 'button'
        item.className = 'cselect-opt'
        item.textContent = opt.textContent
        item.dataset.value = opt.value
        pop.append(item)
      })
      const sync = () => {
        pop.querySelectorAll('.cselect-opt').forEach((item) => item.classList.toggle('active', item.dataset.value === select.value))
      }
      overlay.addEventListener('click', () => {
        const open = !pop.classList.contains('open')
        closeCenterPopups()
        if (open) {
          const up = wrap.hasAttribute('data-popup-up')
          const face = select.getBoundingClientRect()
          const zoom = parseFloat(getComputedStyle(pop).zoom) || 1
          const space = up ? face.top - 8 : window.innerHeight - face.bottom - 8
          pop.style.maxHeight = Math.max(120, Math.min(288, space / zoom)) + 'px'
          pop.classList.add('open')
          overlay.setAttribute('aria-expanded', 'true')
          const active = pop.querySelector('.cselect-opt.active')
          if (active) active.scrollIntoView({ block: 'nearest' })
        } else {
          overlay.setAttribute('aria-expanded', 'false')
        }
      })
      pop.addEventListener('click', (event) => {
        const item = event.target.closest('.cselect-opt')
        if (!item) return
        select.value = item.dataset.value
        select.dispatchEvent(new Event('change', { bubbles: true }))
        sync()
        closeCenterPopups()
      })
      select.before(wrap)
      wrap.append(select, overlay, pop)
      pop.style.fontSize = getComputedStyle(select).fontSize
      sync()
    })
  }
  document.addEventListener('click', (event) => {
    if (!event.target.closest('.cselect')) closeCenterPopups()
  })
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeCenterPopups()
  })
  initCenterPopups()
  /* 四行统一宽度：基准 = 查询行所在面板内容宽；查询/维护/灯光行 = 基准，设置行 = 基准 - 24（面板自身内边距）。 */
  let rowBaseWidth = null
  const syncMatchRows = () => {
    const queryLine = document.querySelector('#app .query-line')
    const setRow = document.querySelector('#app .set-row')
    if (!queryLine || !setRow) return
    const zoom = parseFloat(getComputedStyle(queryLine).zoom) || 1
    if (!queryLine.style.width) {
      const rect = queryLine.getBoundingClientRect()
      rowBaseWidth = Math.max(320, Math.round(rect.width / zoom * 100) / 100)
    }
    const width = rowBaseWidth + 'px'
    queryLine.style.width = width
    document.querySelector('#app .maintenance-line').style.width = width
    document.querySelector('#app .lighting-line').style.width = width
    setRow.style.width = Math.max(320, rowBaseWidth - 24) + 'px'
    /* 设置面板内边距与其他面板不同，按第一行控件边缘自动校准设置行的左边距与宽度（两段式：先边距后宽度） */
    const qFirst = queryLine.children[0]
    const qLast = queryLine.children[queryLine.children.length - 1]
    const sFirst = setRow.children[0]
    const sLast = setRow.children[setRow.children.length - 1]
    const dz = parseFloat(getComputedStyle(setRow).zoom) || 1
    if (!setRow.style.marginLeft) {
      const deltaL = Math.round((qFirst.getBoundingClientRect().left - sFirst.getBoundingClientRect().left) / dz)
      if (deltaL) setRow.style.marginLeft = deltaL + 'px'
    }
    const deltaR = Math.round((qLast.getBoundingClientRect().right - sLast.getBoundingClientRect().right) / dz)
    if (deltaR) setRow.style.width = Math.max(320, parseFloat(setRow.style.width) + deltaR) + 'px'
  }
  const repaint = () => {
    document.querySelector('#page-content').innerHTML = window.PreviewPage.render(state)
    arrange()
    initCenterPopups()
    syncMatchRows()
    if (page === 'Teach') {
      document.querySelector('.program-item.selected')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      document.querySelector('.point-row.selected')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
    syncStatus()
  }
  syncMatchRows()
  const notify = (message) => {
    const output = document.querySelector('.console-lines')
    const line = document.createElement('p')
    line.innerHTML = `<time>${new Date().toLocaleTimeString('zh-CN', { hour12: false })}</time><span class="log-kind">演示</span><span>${U.escape(message)}</span>`
    output.append(line)
    while (output.children.length > 40) output.firstElementChild.remove()
    output.scrollTop = output.scrollHeight
    const toast = document.querySelector('.toast')
    toast.textContent = message
    toast.classList.add('visible')
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => toast.classList.remove('visible'), 2200)
  }
  const preview = (command) => {
    if (!state.connected) return notify('请先连接模拟设备')
    if (command === '#STATUS') return notify(`模拟状态：${document.querySelector('[data-robot-state]').textContent}；${state.teaching ? '示教中' : '六轴在线'}`)
    if (command === '#GETJPOS') return notify(`模拟关节：${state.joints.join(', ')} °`)
    notify(`命令预览：${command} · 未发送到真实设备`)
  }
  const stop = () => {
    clearInterval(playbackTimer)
    state.playing = false
    state.paused = false
    state.estop = false
    state.finished = false
    syncStatus()
  }
  const save = () => {
    if (!validInputs(document.querySelector('.point-table')) || !validPrograms(state.programs)) return notify('请检查程序名称及所有点位参数')
    try {
      localStorage.setItem(storageKey, JSON.stringify(state.programs))
      state.dirty = false
      repaint()
      notify('所有示教程序已保存到此浏览器')
    } catch { notify('当前浏览器不允许本地保存，修改仍保留在页面内') }
  }
  const markDirty = () => {
    state.dirty = true
    document.querySelector('.save-state').textContent = '未保存'
    document.querySelector('[data-duration]').textContent = program().points.reduce((sum, point) => sum + (Number(point.duration) || 0), 0).toFixed(1)
  }
  if (integrated) {
    const drafts = new Map()
    const switchPage = () => {
      const requested = location.hash.slice(1) || 'BasicSettings'
      const next = pages.find((item) => item.id === requested)
      if (!next || next.id === page) return

      // 保存尚未应用的配置；关节和示教内容由共享状态维护。
      const fields = page === 'BasicSettings'
        ? [...document.querySelectorAll('#page-content input[id], #page-content select[id]')]
        : [...document.querySelectorAll('#command-mode')]
      drafts.set(page, fields.map((input) => [input.id, input.value]))

      page = next.id
      variant = integrated.layouts[page]
      state.page = page
      state.variant = variant
      document.body.dataset.page = page
      document.body.dataset.variant = variant
      window.PreviewPage = window.PreviewPages[page]
      document.title = `${next.name} · T3 整合预览`
      document.querySelector('h1').textContent = next.name
      document.querySelector('.page-heading > div > span').textContent = next.subtitle
      document.querySelectorAll('[data-view]').forEach((link) => {
        const active = link.dataset.view === page
        link.classList.toggle('active', active)
        if (active) link.setAttribute('aria-current', 'page')
        else link.removeAttribute('aria-current')
      })
      repaint()
      for (const [id, value] of drafts.get(page) || []) {
        const input = document.getElementById(id)
        if (input) input.value = value
      }
      if (page === 'BasicSettings') {
        document.querySelector('.rgb-swatch').style.setProperty('--light', `rgb(${number('rgb-r')},${number('rgb-g')},${number('rgb-b')})`)
      }
    }
    window.addEventListener('hashchange', switchPage)
    document.title = `${current.name} · T3 整合预览`
  }
  document.addEventListener('click', (event) => {
    const target = event.target.closest('button')
    if (!target || target.disabled) return
    if (target.dataset.command) {
      const command = target.dataset.command
      const node = text('query-node')
      return preview(command === '#ONLINE' && node && node !== 'all' ? `${command} ${node}` : command)
    }
    const action = target.dataset.action
    if (!action) return
    if (action === 'connect') {
      state.connected = !state.connected
      if (!state.connected) { stop(); state.teaching = false; state.teachMode = 'none' }
      else state.finished = false
      if (page === 'Teach') repaint()
      syncStatus()
      notify(state.connected ? '模拟设备已连接' : '模拟连接已断开')
    } else if (action === 'estop') {
      state.estop = !state.estop
      if (state.estop) {
        clearInterval(playbackTimer)
        state.playing = false
        state.paused = false
        state.teaching = false
        state.teachMode = 'none'
        state.finished = false
      }
      syncStatus()
      notify(state.estop ? '已触发急停 · !ESTOP' : '急停已复位')
    } else if (action === 'stop') {
      stop()
      state.teaching = false
      state.teachMode = 'none'
      if (page === 'Teach') repaint()
      notify('演示任务已停止 · !STOP')
    } else if (action === 'pause' || action === 'resume') {
      if (state.estop) return notify('急停未复位，无法继续执行')
      state.paused = action === 'pause'
      syncStatus()
      notify(state.paused ? '演示已暂停 · !PAUSE' : '演示已恢复 · !RESUME')
    } else if (action === 'clear-log') {
      document.querySelector('.console-lines').replaceChildren()
    } else if (action === 'toggle-console') {
      const panel = document.querySelector('.console-panel')
      const collapsed = panel.classList.toggle('collapsed')
      target.textContent = collapsed ? '展开' : '收起'
      target.setAttribute('aria-expanded', String(!collapsed))
    } else if (action === 'query-limit' || action === 'query-pid') {
      const prefix = action === 'query-limit' ? 'limit' : 'pid'
      const node = text(`query-${prefix}-node`)
      const parameter = text(`${prefix}-parameter`)
      if (node === 'all' && parameter) return notify('查询单项参数时，请选择具体节点')
      preview(`${prefix === 'limit' ? '#GETLIMIT' : '#GETPID'} ${node === 'all' ? '' : node} ${parameter}`.trim())
    } else if (action === 'write-limit' || action === 'write-pid') {
      const panel = target.closest('.parameter-panel')
      if (!validInputs(panel)) return
      const prefix = action === 'write-limit' ? 'limit' : 'pid'
      const values = [...panel.querySelectorAll('input[type="number"]')].map((input) => input.value)
      preview(`${prefix === 'limit' ? '#SETLIMIT' : '#SETPID'} ${text(prefix + '-node')} ${values.join(' ')}`)
    } else if (action === 'rgb-mode') {
      preview(`!RGB_MODE ${text('rgb-mode')}`)
    } else if (action === 'rgb-apply') {
      if (validInputs(document.querySelector('.rgb-panel'))) preview(`!RGB_CUSTOM ${number('rgb-r')} ${number('rgb-g')} ${number('rgb-b')}`)
    } else if (action === 'offset' || action === 'reboot') {
      preview(`${action === 'offset' ? '#OFFSET_J' : '#REBOOT'} ${text(action + '-node')}`.trim())
    } else if (action === 'hand-current') {
      if (document.querySelector('#hand-current').reportValidity()) preview(`!HD_I ${number('hand-current')}`)
    } else if (action === 'move-joint' || action === 'move-all') {
      if (!state.connected || state.paused) return notify('请先连接模拟设备并恢复运行')
      if (!validInputs(document.querySelector('.joints-panel'))) return
      if (action === 'move-joint') state.joints[Number(target.dataset.axis)] = state.target[Number(target.dataset.axis)]
      else state.joints = [...state.target]
      document.querySelectorAll('[data-current]').forEach((element) => { element.textContent = state.joints[Number(element.dataset.current)].toFixed(1) + '°' })
      state.finished = true
      if (state.teaching && state.teachMode === 'drag') {
        program().points.push({ ...defaultPoint(), joints: [...state.joints], hand: state.hand })
        state.pointIndex = program().points.length - 1
        state.dirty = true
        if (page === 'Teach') repaint()
        notify(`拖动示教已自动记录点位 ${state.pointIndex + 1}`)
      }
      syncStatus()
      if (!(state.teaching && state.teachMode === 'drag')) notify(`模拟运动完成：${state.joints.join(', ')} °`)
    } else if (action === 'hand-position') {
      if (document.querySelector('#hand-value').reportValidity()) preview(`!HD_POS ${state.hand}`)
    } else if (action === 'teach-edit' || action === 'teach-drag') {
      if (state.playing) return notify('请先停止回放再切换示教方式')
      if (action === 'teach-drag' && !state.connected) return notify('请先连接模拟设备再进入拖动示教')
      state.teaching = action === 'teach-drag'
      state.teachMode = state.teaching ? 'drag' : 'edit'
      if (state.teaching || state.teachMode === 'edit') state.finished = false
      repaint()
      syncStatus()
      notify(state.teaching ? '已切换为拖动示教' : '已切换为编辑示教')
    } else if (action === 'teach-on' || action === 'teach-off') {
      if (!state.connected || state.playing) return notify('请先连接模拟设备并停止回放')
      state.teaching = action === 'teach-on'
      state.teachMode = state.teaching ? 'drag' : 'none'
      if (state.teaching) state.finished = false
      repaint()
      syncStatus()
      notify(state.teaching ? '进入模拟拖动示教 · !TEACH_ON' : '退出模拟示教 · !TEACH_OFF')
    } else if (action === 'delete-program') {
      if (state.playing) return
      if (state.programs.length <= 1) return notify('至少保留一个示教程序')
      const index = state.programIndex
      state.programs.splice(index, 1)
      state.programIndex = Math.min(index, state.programs.length - 1)
      state.pointIndex = 0
      state.dirty = true
      repaint()
      notify('已删除示教程序')
    } else if (action === 'select-program' || action === 'new-program') {
      if (state.playing || !validInputs(document.querySelector('.point-table'))) return
      if (action === 'new-program') {
        state.programs.push({ name: `示教 ${state.programs.length + 1}`, points: [defaultPoint()] })
        state.programIndex = state.programs.length - 1
        state.dirty = true
      } else state.programIndex = Number(target.dataset.index)
      state.pointIndex = 0
      repaint()
    } else if (action === 'select-point') {
      if (state.playing) return
      state.pointIndex = Number(target.dataset.index)
      repaint()
    } else if (action === 'save-program') {
      save()
    } else if (action === 'add-point' || action === 'record-point') {
      if (state.playing || !validInputs(document.querySelector('.point-table'))) return
      if (action === 'record-point' && (!state.teaching || !state.connected)) return notify('请先进入拖动示教')
      program().points.push(action === 'record-point' ? { ...defaultPoint(), joints: [...state.joints], hand: state.hand } : defaultPoint())
      state.pointIndex = program().points.length - 1
      state.dirty = true
      repaint()
      notify(action === 'record-point' ? '已采集模拟位置' : '已添加示教点')
    } else if (action === 'run-point' || action === 'play-program') {
      if (!state.connected || state.teaching || state.paused) return notify('请先连接模拟设备、退出示教并恢复运行')
      if (!validInputs(document.querySelector('.point-table')) || !program().points.every(validPoint)) return
      if (action === 'run-point') {
        state.pointIndex = Number(target.dataset.index)
        state.joints = [...program().points[state.pointIndex].joints]
        state.hand = program().points[state.pointIndex].hand
        state.finished = true
        repaint()
        syncStatus()
        return notify(`已模拟执行点位 ${state.pointIndex + 1}`)
      }
      if (state.playing) return
      state.playing = true
      state.finished = false
      state.pointIndex = 0
      state.joints = [...program().points[0].joints]
      state.hand = program().points[0].hand
      repaint()
      syncStatus()
      notify('开始本地程序回放')
      let elapsed = 0
      playbackTimer = setInterval(() => {
        if (state.paused) return
        elapsed += 100
        if (elapsed < program().points[state.pointIndex].duration * 1000) return
        elapsed = 0
        if (state.pointIndex === program().points.length - 1 && !state.loop) {
          stop()
          state.finished = true
          notify('程序演示回放完成')
        } else {
          state.pointIndex = (state.pointIndex + 1) % program().points.length
          state.joints = [...program().points[state.pointIndex].joints]
          state.hand = program().points[state.pointIndex].hand
        }
        if (page === 'Teach') repaint()
        syncStatus()
      }, 100)
    }
  })
  document.addEventListener('input', (event) => {
    const input = event.target
    if (input.dataset.axis !== undefined && input.tagName === 'INPUT') {
      const axis = Number(input.dataset.axis)
      state.target[axis] = Number(input.value)
      document.querySelectorAll(`input[data-axis="${axis}"]`).forEach((other) => { if (other !== input) other.value = input.value })
      document.querySelector(`input[type="range"][data-axis="${axis}"]`).style.setProperty('--progress', `${(state.target[axis] - U.limits[axis][0]) / (U.limits[axis][1] - U.limits[axis][0]) * 100}%`)
    }
    if (input.id === 'hand-position' || input.id === 'hand-value') {
      state.hand = Number(input.value)
      document.querySelector('#hand-position').value = input.value
      document.querySelector('#hand-value').value = input.value
      document.querySelector('#hand-position').style.setProperty('--progress', `${state.hand}%`)
    }
    if (input.id === 'program-name') {
      program().name = input.value
      document.querySelector('.program-item.selected b').textContent = input.value || '未命名程序'
      markDirty()
    }
    if (input.dataset.pointAxis !== undefined || input.dataset.pointField) {
      const point = program().points[Number(input.dataset.row)]
      const value = input.value === '' ? null : Number(input.value)
      if (input.dataset.pointAxis !== undefined) point.joints[Number(input.dataset.pointAxis)] = value
      else point[input.dataset.pointField] = value
      markDirty()
    }
    if (input.id === 'loop-playback') state.loop = input.checked
    if (['rgb-r', 'rgb-g', 'rgb-b'].includes(input.id)) {
      document.querySelector('.rgb-swatch').style.setProperty('--light', `rgb(${number('rgb-r')},${number('rgb-g')},${number('rgb-b')})`)
    }
  })
  document.querySelector('.console-form').addEventListener('submit', (event) => {
    event.preventDefault()
    const input = event.currentTarget.querySelector('input')
    if (input.value.trim()) preview(input.value.trim())
    input.value = ''
  })
  window.addEventListener('beforeunload', (event) => {
    if (state.dirty && !document.body.classList.contains('thumbnail')) { event.preventDefault(); event.returnValue = '' }
  })
})()
