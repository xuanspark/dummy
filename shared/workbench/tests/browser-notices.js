async () => {
  // 刷新热更新页面后执行；全部接口隔离，不连接设备或真实WebSocket。
  const nativeFetch = window.fetch.bind(window)
  const NativeWebSocket = window.WebSocket
  const qa = { calls: [], portMode: 'empty', delay: 0, errors: [] }
  const captureError = event => qa.errors.push(event.message || String(event.reason))
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
  const target = document.querySelector('#app')
  if (!target) throw new Error('请先打开当前项目热更新页面')
  target.__vue_app__?.unmount()

  window.addEventListener('error', captureError)
  window.addEventListener('unhandledrejection', captureError)
  window.fetch = async (input, options) => {
    const url = String(input?.url || input)
    if (!url.includes('/api/')) return nativeFetch(input, options)
    const method = options?.method || input?.method || 'GET'
    qa.calls.push({ url, method })
    if (method !== 'GET') throw new Error('隔离验收禁止写入或发送设备指令')
    let data = {}
    let status = 200
    if (url.includes('/device/ports')) {
      if (qa.delay) await sleep(qa.delay)
      if (qa.portMode === 'fail') {
        status = 503
        data = { detail: '串口扫描失败，请重试' }
      } else {
        data = {
          ports: qa.portMode === 'found'
            ? [{ device: 'COM_TEST', description: '隔离测试端口' }] : [],
        }
      }
    } else if (url.includes('/status')) {
      data = {
        connected: false, port_open: false, state: 'DISCONNECTED',
        fault: 'none', nodes: [], enabled: false,
      }
    } else if (url.includes('/logs')) {
      data = { entries: [], cursor: 0 }
    } else if (url.includes('/health')) {
      data = { version: 'isolated', simulation: false }
    } else if (url.includes('/tasks')) {
      data = { tasks: [] }
    } else {
      throw new Error(`隔离接口未定义：${url}`)
    }
    return new Response(JSON.stringify(data), {
      status, headers: { 'Content-Type': 'application/json' },
    })
  }
  window.WebSocket = class {
    static OPEN = 1
    static CLOSED = 3
    readyState = 3
    addEventListener() {}
    removeEventListener() {}
    close() {}
    send() {}
  }

  let app
  const results = []
  try {
    const vueUrl = performance.getEntriesByType('resource')
      .map(entry => entry.name).find(url => url.includes('/vue.js?v='))
    if (!vueUrl) throw new Error('未发现当前Vite页面使用的Vue模块')
    const { createApp, nextTick } = await import(vueUrl)
    const integratedUrl = performance.getEntriesByType('resource')
      .map(entry => entry.name).find(url => url.includes('/shared/workbench/Integrated/Integrated.vue'))
    if (!integratedUrl) throw new Error('未发现当前工作台模块')
    const { default: Integrated } = await import(integratedUrl)
    for (const edition of ['local', 'ros2']) {
      qa.portMode = 'empty'
      qa.delay = 0
      app = createApp(Integrated, { edition, version: 'isolated' })
      app.mount(target)
      const setup = document.querySelector('.integrated-host').__vueParentComponent.setupState
      const bench = setup.bench
      const deadline = performance.now() + 2000
      while (bench.state.busy && performance.now() < deadline) await sleep(10)
      if (bench.state.busy) throw new Error('初始化扫描未结束')
      await nextTick()
      const checks = {}
      const toast = () => document.querySelector('.feedback-toast')
      const check = (name, value) => { checks[name] = Boolean(value) }
      check('emptyScan', toast()?.textContent.includes('未发现串口'))
      check('aboveNodes', toast().getBoundingClientRect().bottom <=
        document.querySelector('.diagnostic-overview').getBoundingClientRect().top + 0.5)
      check('warningColor', getComputedStyle(toast()).backgroundColor === 'rgb(255, 242, 216)')

      const before = qa.calls.filter(call => call.url.includes('/device/ports')).length
      qa.delay = 80
      await Promise.all([bench.scan(), bench.scan(), bench.scan()])
      check('singleScanWhileBusy', qa.calls.filter(call => call.url.includes('/device/ports')).length === before + 1)
      check('singleBanner', document.querySelectorAll('.feedback-toast').length === 1)
      toast().querySelector('button').click()
      await nextTick()
      check('dismiss', !toast())
      qa.delay = 0
      await bench.scan()
      check('rescanAfterDismiss', toast())

      qa.portMode = 'fail'
      await bench.scan()
      check('failureRedAlert', toast()?.classList.contains('error') && toast().getAttribute('role') === 'alert')
      check('failureText', toast()?.textContent.includes('串口扫描失败'))
      qa.portMode = 'found'
      await bench.scan()
      check('recoveryNotice', toast()?.textContent.includes('发现 1 个串口') && !toast().classList.contains('error'))
      check('portRecovered', bench.connection.port === 'COM_TEST')

      // 第二条提示出现后，第一条提示的旧计时器不得提前清除新内容。
      await sleep(2500)
      qa.portMode = 'empty'
      await bench.scan()
      await sleep(2200)
      check('oldTimerCannotClearNewNotice', toast()?.textContent.includes('未发现串口'))
      await sleep(2500)
      check('autoDismiss', !toast())

      bench.state.notice = '测试提示'
      await nextTick()
      for (const page of ['motion', 'teach', 'settings']) {
        setup.page = page
        await nextTick()
        check(`bannerOn_${page}`, toast()?.getBoundingClientRect().bottom <=
          document.querySelector('.diagnostic-overview').getBoundingClientRect().top + 0.5)
      }
      bench.state.status = {
        connected: true, enabled: false, state: 'EMERGENCY_STOP', fault: 'none', nodes: [],
      }
      await nextTick()
      toast().querySelector('button').click()
      await nextTick()
      check('dismissDoesNotClearEmergency', document.querySelector('.diagnostic-alarm')?.textContent.includes('设备处于急停状态'))
      check('emergencyNotPause', !document.querySelector('.diagnostic-operation')?.textContent.includes('已暂停'))

      bench.state.status = {
        connected: false, port_open: false, state: 'DISCONNECTED', fault: 'none', nodes: [],
      }
      const longText = '异常详情'.repeat(1000)
      bench.state.error = longText
      await nextTick()
      const detail = toast().querySelector('span')
      check('longNoticeKeepsWorkspaceVisible', document.querySelector('.workspace-body').getBoundingClientRect().height >= 100)
      check('longTextPreserved', detail.textContent === longText)
      check('detailScrollable', detail.scrollHeight > detail.clientHeight && getComputedStyle(detail).overflowY === 'auto')
      detail.scrollTop = detail.scrollHeight
      check('detailCanScroll', detail.scrollTop > 0)
      check('detailKeyboardFocusable', detail.tabIndex === 0)
      check('closeRemainsVisible', toast().querySelector('button').getBoundingClientRect().bottom <= toast().getBoundingClientRect().bottom + 0.5)

      bench.state.error = ''
      bench.state.notice = '未发现串口，可重新刷新或手动输入端口'
      const shell = document.querySelector('.integrated-shell')
      shell.style.width = '720px'
      await nextTick()
      check('compactNoOverflow', shell.scrollWidth <= shell.clientWidth)
      app.unmount()
      app = null
      results.push({ edition, checks, failed: Object.keys(checks).filter(name => !checks[name]) })
    }
    return {
      results, errors: qa.errors,
      onlyReads: qa.calls.every(call => call.method === 'GET'),
    }
  } finally {
    app?.unmount()
    window.fetch = nativeFetch
    window.WebSocket = NativeWebSocket
    window.removeEventListener('error', captureError)
    window.removeEventListener('unhandledrejection', captureError)
  }
}
