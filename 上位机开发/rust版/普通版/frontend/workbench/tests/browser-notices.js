async () => {
  // 由 verify_connection.py 在独立页面中运行；夹具只接受读取请求。
  const fixture = window.setNoticeFixture
  if (location.hostname !== '127.0.0.1' || !fixture) throw new Error('请使用本机连接验收夹具')
  const query = selector => document.querySelector(selector)
  const waitFor = async (predicate, message) => {
    for (let i = 0; i < 100; i++) {
      if (predicate()) return
      await new Promise(resolve => setTimeout(resolve, 50))
    }
    throw new Error(message)
  }
  const terminal = () => query('[role="log"]')
  const nodes = () => query('.test-node-collection')?.textContent
  const refresh = () => query('[aria-label="刷新端口"]:enabled')
  await waitFor(() => refresh() && terminal()?.textContent.includes('识别到 1 个端口'), '未收到扫描反馈')
  const initialScans = await fixture('long')
  const button = refresh()
  button.click()
  button.click()
  button.click()
  await waitFor(() => refresh() && terminal().querySelector('[data-tone="error"]'), '扫描失败未写入终端')
  const detail = terminal().querySelector('[data-tone="error"]')
  if (detail.textContent.trim() !== '异常详情'.repeat(1000)) throw new Error('长异常详情被截断')
  if (await fixture('normal') !== initialScans + 1) throw new Error('重复点击导致并发扫描')
  if (terminal().scrollHeight <= terminal().clientHeight || query('.workbench-shell').offsetHeight !== 700) {
    throw new Error('长异常信息未限制在终端内')
  }
  terminal().scrollTop = terminal().scrollHeight
  const headerButton = text => [...document.querySelectorAll('.terminal-panel-header button')]
    .find(item => item.textContent.includes(text))
  await waitFor(() => headerButton('回到最新'), '缺少回到最新按钮')
  headerButton('回到最新').click()
  await waitFor(() => terminal().scrollTop === 0, '没有滚动到最新记录')

  refresh().click()
  await waitFor(() => refresh() && terminal().querySelector('.terminal-entry-message')?.textContent.includes('识别到 1 个端口'),
    '重试成功后终端未显示最新消息')
  for (const title of ['示教控制', '运动控制']) {
    const tab = [...document.querySelectorAll('.test-navigation-item')].find(item => item.textContent.includes(title))
    tab.click()
    await waitFor(() => tab.getAttribute('aria-current') === 'page', '页面切换失败：' + title)
    if (!terminal().contains(detail)) throw new Error('切页后终端记录丢失：' + title)
  }

  await fixture('offline')
  await waitFor(() => nodes() === '服务离线' && terminal().textContent.includes('模拟服务中断'), '服务中断未提示')
  await fixture('emergency')
  await waitFor(() => nodes() === '异常' && terminal().textContent.includes('后端服务连接已恢复'), '服务恢复未提示')
  const emergencyVisible = () => query('.toolbar-status-card:last-child .toolbar-status-value').textContent.trim() === '急停'
  if (!emergencyVisible() || !terminal().textContent.includes('设备处于急停状态')) throw new Error('急停反馈显示错误')
  if (document.querySelectorAll('.test-node-item[data-status="online"]').length !== 7) throw new Error('节点反馈错误')
  const clear = [...document.querySelectorAll('.terminal-panel-input button')].find(item => item.textContent.includes('清空终端'))
  clear.click()
  await waitFor(() => !terminal().querySelector('.terminal-entry'), '终端日志未清空')
  if (!emergencyVisible() || !headerButton('导出故障')) throw new Error('清空终端不应清除急停状态或故障快照')
  return { single_scan: true, scrollable_notice: true, shared_terminal: true, service_recovered: true,
    emergency_and_snapshot_preserved: true }
}
