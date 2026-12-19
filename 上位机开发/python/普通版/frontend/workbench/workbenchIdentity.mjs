export function workbenchName(edition, backendName = '') {
  const editionName = edition === 'ros2' ? 'ROS版' : '普通版'
  return backendName ? `${backendName}${editionName}` : `${edition === 'ros2' ? 'ROS 2 版' : '普通版'}`
}

export function readyNotice(edition, backendName = '', runtime = '') {
  if (runtime === 'offline_preview') return '模拟工作台已就绪，仅使用本地演示数据'
  if (!runtime) return ''
  return `${workbenchName(edition, backendName)}工作台已就绪，请连接设备`
}
