const pageNames = {
  BasicSettings: '基础信息配置',
  MotionControl: '运动控制',
  Teach: '示教控制',
}

const variantNames = {
  1: '标准表格版',
  2: '紧凑监控版',
  3: '操作分区版',
  4: '状态优先版',
  5: '教学演示版',
}

const variantDescriptions = {
  1: '按照参考图的标准表格布局',
  2: '缩短间距，突出连续操作',
  3: '强调命令分区和操作反馈',
  4: '突出连接、设备和安全状态',
  5: '突出教学流程和执行结果',
}

function contextFromPath() {
  const parts = window.location.pathname.split('/').filter(Boolean)
  const file = parts[parts.length - 1] || ''
  const moduleKey = parts[parts.length - 2]
  const version = Number(file.match(/^v([1-5])\.html$/)?.[1] || 1)
  return {
    moduleKey: pageNames[moduleKey] ? moduleKey : '',
    version,
  }
}

function linkFor(moduleKey, version) {
  return `${moduleKey}/v${version}.html`
}

function currentModuleLink(moduleKey, version) {
  return `../${moduleKey}/v${version}.html`
}

function topbar(moduleKey, version) {
  const modules = Object.keys(pageNames)
  const nav = modules.map((key) => {
    const active = key === moduleKey ? 'active' : ''
    return `<a class="${active}" href="${currentModuleLink(key, version)}">${pageNames[key].replace('信息配置', '').replace('控制', '')}</a>`
  }).join('')
  const versions = [1, 2, 3, 4, 5].map((item) => {
    const active = item === version ? 'active' : ''
    return `<a class="${active}" href="v${item}.html">${item}</a>`
  }).join('')
  return `<header class="topbar">
    <div class="brand">机械臂示教工作台</div>
    <nav class="nav">${nav}</nav>
    <nav class="version-nav" aria-label="版本切换"><span class="version-label">版本</span>${versions}</nav>
    <div class="status"><span class="status-dot"></span>静态预览</div>
  </header>`
}

function titlePanel(title, version) {
  return `<section class="title-panel"><h1>${title}</h1><span class="variant-badge">版本 ${version} · ${variantNames[version]}</span></section>`
}

function commandCell(name, code = '', note = '', extra = '') {
  if (!name && !code && !note) {
    return '<div class="command-cell empty"></div>'
  }
  return `<div class="command-cell" data-demo-action="已选择 ${name || code}">
    <span class="command-name">${name}</span>
    ${code ? `<span class="command-code">${code}</span>` : ''}
    ${note ? `<span class="command-note">${note}</span>` : ''}
    ${extra}
  </div>`
}

function toolbarCell(label, command = '') {
  if (!command) {
    return `<div class="toolbar-cell">${label}</div>`
  }
  return `<div class="toolbar-cell command" data-demo-action="已选择${label}">${label}<span class="command-code">${command}</span></div>`
}

function terminal(version, pageName) {
  const lines = {
    1: [['系统状态', 'NORMAL'], ['当前页面', pageName], ['最近命令', '等待操作']],
    2: [['连接状态', 'CONNECTED'], ['当前页面', pageName], ['最近命令', 'READY']],
    3: [['调度状态', 'IDLE'], ['当前页面', pageName], ['最近命令', 'QUEUE:0']],
    4: [['安全状态', 'SAFE'], ['当前页面', pageName], ['最近命令', 'NO_ERROR']],
    5: [['教学状态', 'READY'], ['当前页面', pageName], ['最近命令', 'WAITING']],
  }[version]
  return `<section class="terminal"><div class="terminal-content"><div class="terminal-title">终端，信息显示</div>${lines.map((line) => `<div class="terminal-line"><span>${line[0]}</span><strong>${line[1]}</strong></div>`).join('')}</div></section>`
}

function basicRows(version) {
  const extra = version === 5 ? '<span class="command-note">教学常用</span>' : ''
  return [
    [commandCell('查询系统状态', '#STATUS'), commandCell('查询关节位置', '#GETJPOS'), commandCell('查询笛卡尔位姿', '#GETLPOS'), commandCell('查询当前速度', '#GETSPEED'), commandCell('查询命令模式', '#GETCMDMODE'), commandCell('查询节点状态', '#ONLINE'), commandCell('节点', '', '1～7'), commandCell('')],
    [commandCell('查询运动限制', '#GETLIMIT'), commandCell('节点', '', '0 或 1～7'), commandCell('参数', '', 'ACC / SPEED / CURRENT'), commandCell(''), commandCell(''), commandCell('查询PIDV', '#GETPID'), commandCell('节点', '', '0 或 1～7'), commandCell('参数', '', 'KP / KI / KD / KV')],
    [commandCell('零点标定', '!CALIBRATION', '维护操作'), commandCell('设置零点偏移', '#OFFSET_J'), commandCell('节点 0，或 1～7'), commandCell('手爪零点标定', '!HD_ZERO'), commandCell('设置手爪电流', '!HD_I'), commandCell('参数', '', 'A'), commandCell('重启设备', '#REBOOT'), commandCell('节点 0，或 1～7')],
    [commandCell(''), commandCell('设置运动限制', '#SETLIMIT'), commandCell('节点 0，或 1～7'), commandCell('参数：ACC / SPEED / CURRENT'), commandCell('参数或空'), commandCell('参数或空'), commandCell('参数或空'), commandCell('')],
    [commandCell('设置控制参数', '#SETPID'), commandCell('节点 0，或 1～7'), commandCell('参数：KP / KI / KD / KV'), commandCell('参数或空'), commandCell('参数或空'), commandCell('参数或空'), commandCell('参数或空'), commandCell('')],
    [commandCell('打开灯光', '!RGB_ON'), commandCell('关闭灯光', '!RGB_OFF'), commandCell('设置灯效模式', '!RGB_MODE'), commandCell('参数'), commandCell('设置自定义灯光', '!RGB_CUSTOM'), commandCell('数值 R'), commandCell('数值 G'), commandCell('数值 B')],
  ].map((row) => row.join('')).join('')
}

function renderBasic(version) {
  const cells = basicRows(version)
  return `${titlePanel('基础信息配置', version)}<main class="page-frame">
    <section class="command-toolbar">
      ${toolbarCell('端口', 'COM3')}${toolbarCell('波特率', '115200')}${toolbarCell('连接', 'CONNECT')}${toolbarCell('急停', '!STOP')}${toolbarCell('暂停', '!PAUSE')}${toolbarCell('恢复', '!RESUME')}${toolbarCell('连接状态', 'CONNECTED')}${toolbarCell('机械臂状态', 'NORMAL')}
    </section>
    <section class="matrix">${cells}</section>
    ${terminal(version, '基础信息配置')}
  </main>`
}

function jointRow(index, value, version) {
  const suffix = version === 4 ? ' · 状态正常' : ''
  return `<div class="joint-row"><div class="joint-name">J${index}</div><label class="joint-slider"><input type="range" min="-180" max="180" value="${value}" data-range-value="#joint-value-${index}"></label><div class="joint-value" id="joint-value-${index}">${value.toFixed(2)}°${suffix}</div><div class="joint-action"><button class="execute-btn" data-demo-action="J${index} 执行命令">执行</button></div></div>`
}

function renderMotion(version) {
  const motionCommands = [
    commandCell('启动机械臂', '!START'), commandCell('关闭机械臂', '!CLOSE'), commandCell('工作姿态', '!HOME'), commandCell('回零点姿态', '!RESET'), commandCell('使能手爪', '!HD_EN'), commandCell('失能手爪', '!HD_DIS'), commandCell('设置命令模式', '#CMDMODE'), commandCell('机械臂状态', '', '模式 1：顺序点位 / 2：可中断点位'),
    commandCell('张开手爪', '!HD_O'), commandCell('闭合手爪', '!HD_C'), commandCell(''), commandCell(''), commandCell(''), commandCell(''), commandCell('设置手爪开度', '!HD_POS'), commandCell('参数', '', '0～100%'),
  ].join('')
  const values = [0, 0, 90, 0, 0, 0]
  return `${titlePanel('运动控制', version)}<main class="page-frame">
    <section class="command-toolbar">
      ${toolbarCell('端口', 'COM3')}${toolbarCell('波特率', '115200')}${toolbarCell('连接', 'CONNECT')}${toolbarCell('急停', '!STOP')}${toolbarCell('暂停', '!PAUSE')}${toolbarCell('恢复', '!RESUME')}${toolbarCell('连接状态', 'CONNECTED')}${toolbarCell('机械臂状态', 'ENABLED')}
    </section>
    <section class="motion-command-grid">${motionCommands}</section>
    <section class="joint-list">${values.map((value, index) => jointRow(index + 1, value, version)).join('')}</section>
    ${terminal(version, '运动控制')}
  </main>`
}

function teachRow(index, version) {
  const values = ['0.00', '0.00', index === 1 ? '90.00' : '0.00', '0.00', '0.00', '0.00', index % 2 ? '0' : '50']
  return `<tr data-select-row><td class="program-name">示教${Math.ceil(index / 3)}</td><td class="index-cell">${index}</td>${values.map((value) => `<td>${value}</td>`).join('')}<td class="run-cell">${version === 5 ? '00:02' : '2 s'}</td><td class="action-cell"><button class="small-action" data-demo-action="点位 ${index} 已执行">执行</button></td></tr>`
}

function renderTeach(version) {
  const rows = Array.from({ length: 14 }, (_, index) => teachRow(index + 1, version)).join('')
  return `${titlePanel('示教控制', version)}<main class="page-frame">
    <section class="command-toolbar teach-toolbar">
      ${toolbarCell('端口', 'COM3')}${toolbarCell('波特率', '115200')}${toolbarCell('连接', 'CONNECT')}${toolbarCell('急停', '!STOP')}${toolbarCell('暂停', '!PAUSE')}${toolbarCell('恢复', '!RESUME')}${toolbarCell('连接状态', 'CONNECTED')}${toolbarCell('机械臂状态', 'TEACH READY')}
    </section>
    <section class="teach-toolbar">
      ${commandCell('进入示教', '!TEACH_ON', '必须使用')}${commandCell('退出示教', '!TEACH_OFF', '必须使用')}${commandCell('新建示教程序', '', '创建程序')}${commandCell('拖动示教 / 编辑示教', '', '记录点位')}${commandCell('')}${commandCell('')}${commandCell('')}${commandCell('')}
    </section>
    <section class="teach-footer"><span>示教程序：示教程序 1</span><span>编辑示教程序：基础抓取流程</span><button class="add-point" data-demo-action="已新增示教点">＋ 新增点位</button></section>
    <section class="teach-table-wrap"><table class="teach-table"><thead><tr><th class="program-name">示教程序</th><th class="index-cell">序号</th><th>J1</th><th>J2</th><th>J3</th><th>J4</th><th>J5</th><th>J6</th><th>J7</th><th class="run-cell">运行时间</th><th class="action-cell">执行</th></tr></thead><tbody>${rows}</tbody></table></section>
    ${terminal(version, '示教控制')}
  </main>`
}

function overview() {
  const cards = Object.entries(pageNames).map(([key, title]) => `<article class="overview-card"><h2>${title}</h2><p>参考图布局静态版本</p>${[1, 2, 3, 4, 5].map((version) => `<a href="${linkFor(key, version)}">版本 ${version} · ${variantNames[version]}</a>`).join('')}</article>`).join('')
  return `<header class="topbar"><div class="brand">机械臂示教工作台</div><nav class="nav"><a class="active" href="index.html">版本总览</a><a href="BasicSettings/v1.html">基础设置</a><a href="MotionControl/v1.html">运动控制</a><a href="Teach/v1.html">示教控制</a></nav><div class="version-nav"><span class="version-label">共 5 套</span></div><div class="status"><span class="status-dot"></span>静态预览</div></header><section class="overview"><h1>三大页面静态审定</h1><p>按照参考图制作的 5 套布局，每套包含基础信息配置、运动控制和示教控制三个页面。</p><div class="overview-grid">${cards}</div></section>`
}

function showToast(message) {
  const old = document.querySelector('.toast')
  if (old) old.remove()
  const toast = document.createElement('div')
  toast.className = 'toast'
  toast.textContent = message || '操作已记录'
  document.body.appendChild(toast)
  window.setTimeout(() => toast.remove(), 1500)
}

function bindInteractions() {
  document.querySelectorAll('[data-demo-action]').forEach((element) => {
    element.addEventListener('click', () => showToast(element.dataset.demoAction))
  })
  document.querySelectorAll('[data-range-value]').forEach((input) => {
    const output = document.querySelector(input.dataset.rangeValue)
    const update = () => {
      if (output) output.textContent = `${Number(input.value).toFixed(2)}°`
    }
    input.addEventListener('input', update)
  })
  document.querySelectorAll('[data-select-row]').forEach((row) => {
    row.addEventListener('click', () => {
      document.querySelectorAll('[data-select-row]').forEach((item) => item.classList.remove('selected'))
      row.classList.add('selected')
    })
  })
}

const context = contextFromPath()
document.body.className = context.version ? `variant-${context.version}` : ''
if (!context.moduleKey) {
  document.body.innerHTML = `<div class="app-shell">${overview()}</div>`
} else {
  const title = pageNames[context.moduleKey]
  const content = context.moduleKey === 'BasicSettings'
    ? renderBasic(context.version)
    : context.moduleKey === 'MotionControl'
      ? renderMotion(context.version)
      : renderTeach(context.version)
  document.body.innerHTML = `<div class="app-shell">${topbar(context.moduleKey, context.version)}${content}</div>`
}
bindInteractions()
