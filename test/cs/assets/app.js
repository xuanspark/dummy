/* 所有动作仅驱动本地界面演示，不调用设备或后端接口。 */
(() => {
  const U = window.UI
  const variant = Number(document.body.dataset.variant)
  const page = document.body.dataset.page
  const theme = U.styles[variant - 1]
  const pages = [
    { id: 'BasicSettings', name: '基础信息配置', short: '基础配置', icon: 'sliders', description: '准备就绪，再开始每一次精确操作。' },
    { id: 'MotionControl', name: '运动控制', short: '运动控制', icon: 'arm', description: '从一个角度，到一个精准的动作。' },
    { id: 'Teach', name: '示教控制', short: '示教程序', icon: 'layers', description: '记录动作，让下一次操作自然发生。' },
  ]
  const current = pages.find((item) => item.id === page)
  const storageKey = `t3-design-v2-${variant}`
  const defaultPoint = (index = 0) => ({ joints: [index * 12, 0, 90 - index * 5, 0, 0, 0], hand: index === 1 ? 80 : 20, duration: 2.5 })
  const validPoint = (point) => point && Array.isArray(point.joints) && point.joints.length === 6 &&
    point.joints.every((value, index) => Number.isFinite(value) && value >= U.limits[index][0] && value <= U.limits[index][1]) &&
    Number.isFinite(point.hand) && point.hand >= 0 && point.hand <= 100 &&
    Number.isFinite(point.duration) && point.duration >= .1 && point.duration <= 60
  const validPrograms = (items) => Array.isArray(items) && items.length > 0 && items.every((item) =>
    item && typeof item.name === 'string' && item.name.trim() && Array.isArray(item.points) && item.points.length && item.points.every(validPoint))
  let saved
  try { saved = JSON.parse(localStorage.getItem(storageKey)) } catch { saved = null }
  const state = {
    variant, page, connected: true, teaching: false, paused: false,
    joints: [0, 0, 90, 0, 0, 0], target: [0, 0, 90, 0, 0, 0],
    programIndex: 0, pointIndex: 0, playing: false, dirty: false,
    programs: validPrograms(saved) ? saved : [
      { name: '工件拾取与放置', points: [defaultPoint(), defaultPoint(1), defaultPoint(2)] },
      { name: '工作台往返', points: [defaultPoint(), defaultPoint(1)] },
      { name: '末端姿态校准', points: [defaultPoint()] },
    ],
  }
  let playbackTimer
  const nav = pages.map((item, index) => `<a class="nav-item ${item.id === page ? 'active' : ''}" href="../${item.id}/v${variant}.html">${U.icon(item.icon)}<span>${item.short}</span>
      <small>0${index + 1}</small>
      </a>`).join('')
  const versions = U.styles.map((item, index) => `<a href="v${index + 1}.html" class="${variant === index + 1 ? 'active' : ''}" title="${item.name}方案">${String(index + 1).padStart(2, '0')} <span>${item.name}</span>
      </a>`).join('')
  const brand = `<a class="brand" href="../index.html">
      <span class="brand-mark">${U.icon('arm')}</span>
      <span>T3<span class="brand-sub">机械臂工作台</span>
      </span>
      </a>`
  const rail = `<aside class="sidebar">${brand}<div class="nav-label">工作空间</div>
      <nav>${nav}</nav>
      <div class="sidebar-device">
      <div class="device-avatar">${U.icon('arm')}</div>
      <b>六轴机械臂</b>
      <span>T3 · 普通版本</span>
      <div class="device-ready">
      <i class="status-dot">
      </i> 本地演示环境</div>
      </div>
      <a class="back-link" href="../index.html">${U.icon('grid')}<span>全部设计方案</span>
      </a>
      <div class="sidebar-footer">
      <span class="avatar">研</span>
      <div>研发工作空间<small>设计预览 v2.0.0</small>
      </div>${U.icon('chevron')}</div>
      </aside>`
  const topNav = `<header class="horizontal-nav">${brand}<nav>${nav}</nav>
      <a class="back-link" href="../index.html">${U.icon('grid')}全部方案</a>
      <span class="avatar">研</span>
      </header>`
  const connection = `<section class="connection-bar" aria-label="连接与快捷控制">
      <div class="connection-fields">
      <span class="connection-symbol">${U.icon('plug')}</span>
      <label>端口<select aria-label="端口">
      <option>COM3</option>
      <option>COM4</option>
      <option>COM5</option>
      </select>
      </label>
      <label>波特率<select aria-label="波特率">
      <option>115200</option>
      <option>57600</option>
      <option>38400</option>
      </select>
      </label>${U.button('断开模拟', 'connect', '', 'connection-button')}</div>
      <span class="connection-status">
      <i class="status-dot">
      </i>
      <span data-connection>模拟已连接</span>
      </span>
      <div class="transport">${U.button('暂停', 'pause', 'pause', 'quiet')}${U.button('恢复', 'resume', 'play', 'quiet')}${U.button('急停', 'stop', 'stop', 'danger')}</div>
      </section>`
  document.querySelector('#app').innerHTML = `
    <div class="design-switcher">
      <a href="../index.html">${U.icon('grid')} 设计方案</a>
      <div>${versions}</div>
      <span>独立 HTML 预览 <b>15</b>
      </span>
      </div>
    <div class="workspace">${variant === 3 || variant === 4 ? topNav : rail}<div class="main-shell">
      <header class="workspace-header">
      <div class="breadcrumb">工作空间 <span>/</span> ${current.short}</div>
      <div class="header-right">
      <span class="edition-chip">普通版</span>
      <span class="demo-label">
      <i>
      </i> 交互演示</span>
      <span class="avatar">研</span>
      </div>
      </header>
      <main>
      <div class="page-heading">
      <div>
      <div class="eyebrow">${theme.english} <span>/</span> ${String(pages.indexOf(current) + 1).padStart(2, '0')}</div>
      <h1>${current.name}</h1>
      <p>${current.description}</p>
      </div>
      <div class="heading-meta">
      <span>${theme.name}</span>
      <small>方案 0${variant}</small>
      </div>
      </div>${connection}<div id="page-content">${window.PreviewPage.render(state)}</div>
      <section class="console-panel">
      <div class="console-heading">
      <span>${U.icon('terminal')} 操作终端 <small>仅本地演示</small>
      </span>
      <button data-action="clear-log" class="text-button">清空</button>
      </div>
      <div class="console-lines" role="log" aria-live="polite">
      <p>
      <time>就绪</time>
      <span>工作空间已准备就绪。操作将在此显示演示反馈。</span>
      </p>
      </div>
      <form class="console-form">
      <span>›</span>
      <input aria-label="终端命令" placeholder="输入指令，例如 #STATUS">
      <button class="text-button" type="submit">发送 ${U.icon('arrow')}</button>
      </form>
      </section>
      <footer class="page-footer">
      <span>T3 · ${theme.name}设计方案</span>
      <span>原生 HTML 控件 / 本地交互预览</span>
      </footer>
      </main>
      </div>
      </div>
      <div class="toast" role="status">
      </div>`
  if (new URLSearchParams(location.search).has('thumbnail')) document.body.classList.add('thumbnail')
  const log = (message) => {
    const line = document.createElement('p')
    line.innerHTML = `<time>${new Date().toLocaleTimeString('zh-CN', { hour12: false })}</time>
      <span>${U.escape(message)}</span>`
    const output = document.querySelector('.console-lines')
    output.append(line)
    while (output.children.length > 30) output.firstElementChild.remove()
    output.scrollTop = output.scrollHeight
  }
  let toastTimer
  const notify = (message) => {
    log(message)
    const toast = document.querySelector('.toast')
    toast.textContent = message
    toast.classList.add('visible')
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => toast.classList.remove('visible'), 2800)
  }
  const program = () => state.programs[state.programIndex]
  const repaint = () => { document.querySelector('#page-content').innerHTML = window.PreviewPage.render(state) }
  const persist = () => {
    if (!validPrograms(state.programs)) return notify('请检查所有程序的名称、关节范围、手爪开度与运行时间')
    try {
      localStorage.setItem(storageKey, JSON.stringify(state.programs))
      state.dirty = false
      notify('所有示教程序已保存到此浏览器')
    } catch { notify('浏览器未允许本地保存，当前修改仍保留在页面中') }
  }
  const preview = (command) => {
    if (!state.connected) return notify('请先连接模拟设备')
    if (command === '#STATUS') return notify(`模拟状态：${state.teaching ? '示教中' : state.playing ? '回放中' : '就绪'}；六轴在线`)
    if (command === '#GETJPOS') return notify(`模拟关节：${state.joints.join(', ')} °`)
    notify(`命令预览：${command} · 未发送到真实设备`)
  }
  const setTransport = (status) => {
    document.querySelectorAll('[data-robot-status]').forEach((el) => { el.textContent = status })
    document.querySelectorAll('.live-tag i').forEach((el) => { el.style.animationPlayState = state.paused ? 'paused' : 'running' })
  }
  const number = (id) => Number(document.getElementById(id)?.value)
  const text = (id) => document.getElementById(id)?.value || ''
  const validInputs = (container) => [...container.querySelectorAll('input[type="number"]:not(:disabled)')].every((input) => input.reportValidity())
  const stop = () => {
    clearInterval(playbackTimer)
    state.playing = false
    state.paused = false
    setTransport('已停止')
  }
  document.addEventListener('click', (event) => {
    const target = event.target.closest('button')
    if (!target) return
    if (target.dataset.command) {
      const command = target.dataset.command
      const node = text('query-node')
      return preview(command === '#ONLINE' && node !== 'all' ? `${command} ${node}` : command)
    }
    const action = target.dataset.action
    if (!action) return
    if (action === 'connect') {
      state.connected = !state.connected
      if (!state.connected) {
        stop()
        state.teaching = false
        if (page === 'Teach') repaint()
      }
      target.querySelector('span').textContent = state.connected ? '断开模拟' : '连接模拟'
      document.querySelector('[data-connection]').textContent = state.connected ? '模拟已连接' : '未连接'
      document.querySelector('.connection-status').classList.toggle('offline', !state.connected)
      notify(state.connected ? '模拟设备已连接' : '模拟连接已断开')
    } else if (action === 'stop') {
      stop()
      if (page === 'Teach') repaint()
      notify('演示任务已停止 · !STOP')
    } else if (action === 'pause' || action === 'resume') {
      state.paused = action === 'pause'
      setTransport(state.paused ? '已暂停' : '准备就绪')
      notify(state.paused ? '演示已暂停 · !PAUSE' : '演示已恢复 · !RESUME')
    } else if (action === 'clear-log') {
      document.querySelector('.console-lines').replaceChildren()
    } else if (action === 'query-limit' || action === 'query-pid') {
      const prefix = action === 'query-limit' ? 'limit' : 'pid'
      preview(`${prefix === 'limit' ? '#GETLIMIT' : '#GETPID'} ${text(prefix + '-node')} ${text(prefix + '-parameter')}`.trim())
    } else if (action === 'write-limit' || action === 'write-pid') {
      const panel = target.closest('.parameter-panel')
      if (!validInputs(panel)) return
      const prefix = action === 'write-limit' ? 'limit' : 'pid'
      const values = [...panel.querySelectorAll('input[type="number"]')].map((input) => input.value)
      preview(`${prefix === 'limit' ? '#SETLIMIT' : '#SETPID'} ${text(prefix + '-node')} ${values.join(' ')}`)
    } else if (action === 'rgb-mode') {
      preview(`!RGB_MODE ${text('rgb-mode')}`)
    } else if (action === 'rgb-apply') {
      if (validInputs(target.closest('.rgb-panel'))) preview(`!RGB_CUSTOM ${number('rgb-r')} ${number('rgb-g')} ${number('rgb-b')}`)
    } else if (action === 'offset' || action === 'reboot') {
      preview(`${action === 'offset' ? '#OFFSET_J' : '#REBOOT'} ${text('maintenance-node')}`)
    } else if (action === 'hand-current') {
      if (document.getElementById('hand-current').reportValidity()) preview(`!HD_I ${number('hand-current')}`)
    } else if (action === 'move-joint' || action === 'move-all') {
      if (!state.connected || state.teaching) return notify('请先连接模拟设备并退出示教模式')
      if (!validInputs(document.querySelector('.joints-panel'))) return
      if (action === 'move-joint') state.joints[Number(target.dataset.axis)] = state.target[Number(target.dataset.axis)]
      else state.joints = [...state.target]
      document.querySelectorAll('[data-current]').forEach((el) => { el.textContent = state.joints[Number(el.dataset.current)].toFixed(1) + '°' })
      notify(`模拟运动完成：${state.joints.join(', ')} °`)
    } else if (action === 'read-position') {
      state.target = [...state.joints]
      repaint()
      notify('已读取模拟关节位置')
    } else if (action === 'hand-position') {
      if (document.getElementById('hand-position').reportValidity()) preview(`!HD_POS ${number('hand-position')}`)
    } else if (action === 'command-mode') {
      preview(`#CMDMODE ${text('command-mode')}`)
    } else if (action === 'teach-on' || action === 'teach-off') {
      if (!state.connected || state.playing) return notify('请先连接模拟设备并停止回放')
      state.teaching = action === 'teach-on'
      repaint()
      notify(state.teaching ? '已进入模拟拖动示教 · !TEACH_ON' : '已退出模拟示教 · !TEACH_OFF')
    } else if (action === 'select-program') {
      if (state.playing) return notify('请先停止回放')
      if (!validInputs(document.querySelector('.point-inspector'))) return
      if (state.dirty && !confirm('当前修改尚未保存，切换后仍保留在本次页面。是否继续？')) return
      state.programIndex = Number(target.dataset.index)
      state.pointIndex = 0
      repaint()
    } else if (action === 'select-point') {
      if (state.playing || !validInputs(document.querySelector('.point-inspector'))) return
      state.pointIndex = Number(target.dataset.index)
      repaint()
    } else if (action === 'new-program') {
      if (state.playing) return notify('请先停止回放')
      if (!validInputs(document.querySelector('.point-inspector'))) return
      state.programs.push({ name: `示教程序 ${state.programs.length + 1}`, points: [defaultPoint()] })
      state.programIndex = state.programs.length - 1
      state.pointIndex = 0
      state.dirty = true
      repaint()
      notify('已新建示教程序')
    } else if (action === 'save-program') {
      if (!validInputs(document.querySelector('.point-inspector'))) return
      if (!program().name.trim()) return notify('请输入程序名称')
      persist()
      repaint()
    } else if (action === 'add-point' || action === 'record-point') {
      if (state.playing) return notify('请先停止回放')
      if (!validInputs(document.querySelector('.point-inspector'))) return
      if (action === 'record-point' && !state.teaching) return notify('请先进入拖动示教')
      program().points.push(action === 'record-point' ? { ...defaultPoint(), joints: [...state.joints] } : defaultPoint())
      state.pointIndex = program().points.length - 1
      state.dirty = true
      repaint()
      notify(action === 'record-point' ? '已采集模拟位置' : '已添加新点位')
    } else if (action === 'run-point' || action === 'play-program') {
      if (!state.connected || state.teaching) return notify('请先连接模拟设备并退出示教')
      if (!validInputs(document.querySelector('.point-inspector'))) return
      if (!program().points.every(validPoint)) return notify('请检查程序中各点位的参数范围')
      if (action === 'run-point') {
        state.joints = [...program().points[state.pointIndex].joints]
        return notify(`正在预览第 ${state.pointIndex + 1} 个点位`)
      }
      if (state.playing) return
      state.playing = true
      state.paused = false
      state.pointIndex = 0
      state.joints = [...program().points[0].joints]
      repaint()
      notify('开始本地程序回放')
      let elapsed = 0
      playbackTimer = setInterval(() => {
        if (state.paused) return
        elapsed += 100
        if (elapsed < program().points[state.pointIndex].duration * 1000) return
        elapsed = 0
        if (state.pointIndex >= program().points.length - 1) {
          stop()
          notify('程序演示回放完成')
        } else {
          state.pointIndex += 1
          state.joints = [...program().points[state.pointIndex].joints]
        }
        repaint()
      }, 100)
    }
  })
  document.addEventListener('input', (event) => {
    const input = event.target
    if (input.dataset.axis !== undefined) {
      const axis = Number(input.dataset.axis)
      state.target[axis] = Number(input.value)
      document.querySelectorAll(`[data-axis="${axis}"]`).forEach((other) => { if (other !== input && other.tagName === 'INPUT') other.value = input.value })
      const progress = (Number(input.value) - U.limits[axis][0]) / (U.limits[axis][1] - U.limits[axis][0]) * 100
      document.querySelector(`[type="range"][data-axis="${axis}"]`)?.style.setProperty('--progress', `${progress}%`)
      document.querySelector('[data-robot-arm]')?.setAttribute('transform', `rotate(${state.target[0] / 12} 264 262)`)
    }
    if (input.id === 'program-name') {
      program().name = input.value
      state.dirty = true
    }
    if (input.dataset.pointAxis !== undefined) {
      program().points[state.pointIndex].joints[Number(input.dataset.pointAxis)] = input.value === '' ? null : Number(input.value)
      state.dirty = true
    }
    if (input.id === 'point-hand' || input.id === 'point-duration') {
      program().points[state.pointIndex][input.id === 'point-hand' ? 'hand' : 'duration'] = input.value === '' ? null : Number(input.value)
      state.dirty = true
    }
    if (input.id?.startsWith('rgb-')) {
      const values = ['r', 'g', 'b'].map((channel) => number(`rgb-${channel}`))
      document.querySelector('.rgb-swatch')?.style.setProperty('--light', `rgb(${values.join(',')})`)
    }
    if (input.id === 'hand-position') {
      document.querySelector('[data-hand-value]').textContent = input.value + '%'
    }
    if (page === 'Teach' && state.dirty) {
      document.querySelector('.sequence-heading .mini-badge').textContent = '未保存'
    }
  })
  document.querySelector('.console-form').addEventListener('submit', (event) => {
    event.preventDefault()
    const input = event.currentTarget.querySelector('input')
    if (input.value.trim()) preview(input.value.trim())
    input.value = ''
  })
  window.addEventListener('beforeunload', (event) => {
    if (state.dirty && !document.body.classList.contains('thumbnail')) {
      event.preventDefault()
      event.returnValue = ''
    }
  })
})()
