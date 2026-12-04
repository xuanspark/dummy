/* 五套方案共享控件与演示数据，页面布局由各视图独立组织。 */
window.UI = (() => {
  const paths = {
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    sliders: '<path d="M4 7h9m4 0h3M4 17h3m4 0h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    arm: '<path d="M4 21h16M8 21v-4l6-6-5-5 3-3 7 7-7 9v2M19 10l3-3-2-2-3 3"/><circle cx="9" cy="6" r="2"/><circle cx="14" cy="11" r="2"/>',
    layers: '<path d="m12 3 10 6-10 6L2 9Zm-9 11 9 5 9-5M3 18l9 5 9-5"/>',
    plug: '<path d="M8 3v5m8-5v5M6 8h12v4a6 6 0 0 1-6 6v4M4 8h16"/>',
    play: '<path d="m8 4 12 8-12 8Z"/>',
    pause: '<path d="M8 5v14M16 5v14"/>',
    stop: '<rect x="5" y="5" width="14" height="14" rx="3"/>',
    arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
    chevron: '<path d="m9 5 7 7-7 7"/>',
    plus: '<path d="M12 4v16M4 12h16"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    save: '<path d="M5 3h12l4 4v14H3V3Zm2 0v6h10V3M7 21v-8h10v8"/>',
    refresh: '<path d="M20 7v5h-5M4 17v-5h5M5.5 7a8 8 0 0 1 14 2M4.5 15a8 8 0 0 0 14 2"/>',
    target: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 1v4m0 14v4M1 12h4m14 0h4"/>',
    terminal: '<path d="m4 6 6 6-6 6m9 0h7"/>',
    light: '<path d="M9 18h6m-6 3h6M8 14a6 6 0 1 1 8 0l-1 3H9Z"/>',
    shield: '<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6Z"/><path d="m8 12 3 3 5-6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
    folder: '<path d="M3 6h7l2 2h9v12H3Z"/>',
    hand: '<path d="M5 14V9h4v5m6 0V9h4v5M5 14l4 5h6l4-5M9 9V4m6 5V4M8 4h8"/>',
    dot: '<circle cx="12" cy="12" r="3"/>',
    cross: '<path d="m6 6 12 12M6 18 18 6"/>',
  }
  const icon = (name, className = '') => `<svg class="icon ${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.grid}</svg>`
  const escape = (value) => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])
  const button = (label, action, symbol = '', style = '', extra = '') => `<button type="button" class="button ${style}" data-action="${action}" ${extra}>${symbol ? icon(symbol) : ''}<span>${label}</span></button>`
  const command = (label, value, symbol = 'arrow', style = '') => `<button type="button" class="command ${style}" data-command="${value}"><span class="command-symbol">${icon(symbol)}</span><span><b>${label}</b><code>${value.split(' ')[0]}</code></span>${icon('chevron', 'command-chevron')}</button>`
  const quick = (english, label, trigger, tone = 'blue', extra = '') => {
    const isCommand = trigger.startsWith('!') || trigger.startsWith('#')
    const binding = isCommand ? `data-command="${trigger}"` : `data-action="${trigger}"`
    return `<button type="button" class="quick tone-${tone}" ${binding} ${extra} aria-label="${label}" title="${trigger}"><b>${english}</b><span>${label}</span></button>`
  }
  const heading = (number, title, meta = '') => `<div class="panel-heading"><div><span class="section-number">${number}</span><h2>${title}</h2></div>${meta ? `<span class="subtle">${meta}</span>` : ''}</div>`
  const field = (label, id, value, min = '', max = '', step = '1') => `<label class="field"><span>${label}</span><input id="${id}" name="${id}" type="number" value="${value}" min="${min}" max="${max}" step="${step}" required></label>`
  const nodeSelect = (id, all = false) => `<select id="${id}" aria-label="节点选择">${all ? '<option value="all">ALL</option>' : ''}${Array.from({ length: 7 }, (_, n) => `<option value="${n + 1}">J${n + 1}</option>`).join('')}</select>`
  const limits = [[-170, 170], [-75, 90], [35, 180], [-180, 180], [-100, 100], [-180, 180]]
  const names = ['底座旋转', '肩部俯仰', '肘部运动', '腕部旋转', '腕部俯仰', '末端旋转']
  const styles = [
    { name: '澄白', english: 'CLARITY', detail: '参考图布局', color: '#6b5bd2' },
    { name: '深空', english: 'ORBIT', detail: '参数分区与顶部程序栏', color: '#66d9c8' },
    { name: '素纸', english: 'ATELIER', detail: '连续参数带与底部手爪条', color: '#ad592f' },
    { name: '极光', english: 'AURORA', detail: '手爪前置与右侧程序栏', color: '#2872c4' },
    { name: '钛灰', english: 'STUDIO', detail: '紧凑工具工作台', color: '#456586' },
  ]
  const robot = () => `
    <svg class="robot" viewBox="0 0 520 400" role="img" aria-label="六轴机械臂工作姿态示意">
      <defs>
        <linearGradient id="metal" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fafcff"/><stop offset=".45" stop-color="#d5dce4"/><stop offset="1" stop-color="#8391a4"/></linearGradient>
        <linearGradient id="metalSide" x1="0" y1="0" x2="1" y2=".2"><stop stop-color="#8795a6"/><stop offset="1" stop-color="#cad3de"/></linearGradient>
        <linearGradient id="accentMetal" x1="0" y1="0" x2="1" y2="1"><stop stop-color="var(--accent)"/><stop offset="1" stop-color="var(--accent-deep)"/></linearGradient>
        <radialGradient id="ground"><stop stop-color="var(--ink)" stop-opacity=".19"/><stop offset="1" stop-color="var(--ink)" stop-opacity="0"/></radialGradient>
        <pattern id="stageDots" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" fill="var(--ink)" opacity=".12"/></pattern>
      </defs>
      <rect width="520" height="400" fill="url(#stageDots)"/>
      <g class="robot-orbits" fill="none" stroke="var(--accent)" opacity=".2">
        <ellipse cx="260" cy="308" rx="180" ry="62"/><ellipse cx="260" cy="308" rx="130" ry="42"/>
        <path d="M72 308h376M260 245v130" stroke-dasharray="4 6"/>
        <path d="M110 300V95h295" stroke-dasharray="4 7"/>
      </g>
      <ellipse cx="268" cy="326" rx="125" ry="38" fill="url(#ground)"/>
      <g class="robot-assembly">
        <path class="robot-part" d="m207 300 67-18 60 23-67 22Z" fill="url(#metal)"/>
        <path class="robot-part" d="m207 300 60 27v12l-60-26Z" fill="#718094"/>
        <path class="robot-part" d="m267 327 67-22v12l-67 22Z" fill="#aab8c7"/>
        <path class="robot-part" d="M231 261h66v43c-17 16-49 14-66-1Z" fill="url(#metalSide)"/>
        <ellipse cx="264" cy="262" rx="33" ry="14" fill="url(#accentMetal)"/>
        <g data-robot-arm>
          <path class="robot-part" d="m240 264-44-84 27-22 58 101Z" fill="url(#metal)"/>
          <path class="robot-part" d="m196 180-10-4 38 87 16 1Z" fill="#8a98a8"/>
          <ellipse cx="208" cy="172" rx="28" ry="31" transform="rotate(-23 208 172)" fill="url(#accentMetal)"/>
          <ellipse cx="213" cy="171" rx="16" ry="19" transform="rotate(-23 213 171)" fill="#e9eff7"/>
          <ellipse cx="214" cy="171" rx="7" ry="10" fill="#344250"/>
          <path class="robot-part" d="m220 152 95-69 25 23-112 83Z" fill="url(#metal)"/>
          <path class="robot-part" d="m228 189 112-83 4 12-111 82Z" fill="#8695a5"/>
          <path d="m234 155 72-51" stroke="var(--accent)" stroke-width="5" stroke-linecap="round"/>
          <ellipse cx="326" cy="101" rx="23" ry="27" transform="rotate(-37 326 101)" fill="url(#accentMetal)"/>
          <ellipse cx="332" cy="101" rx="13" ry="17" transform="rotate(-37 332 101)" fill="#dce6f1"/>
          <path class="robot-part" d="m340 98 53 49-17 23-50-48Z" fill="url(#metal)"/>
          <path class="robot-part" d="m376 170 17-23 7 9-16 23Z" fill="#64758a"/>
          <ellipse cx="392" cy="166" rx="11" ry="17" transform="rotate(38 392 166)" fill="url(#accentMetal)"/>
          <path d="m392 178 15 19 14-10M399 165l20 8 4 13" fill="none" stroke="#354454" stroke-width="8" stroke-linecap="square"/>
          <path d="m410 194 5 9m9-20 6 7" stroke="var(--accent)" stroke-width="4"/>
        </g>
      </g>
      <g class="robot-annotations" font-family="Consolas, monospace" font-size="11" fill="var(--muted)">
        <path d="M178 174h-53m219-86 35-25h39M287 276h96" fill="none" stroke="var(--muted)" stroke-width=".7"/>
        <circle cx="178" cy="174" r="3" fill="var(--accent)"/><circle cx="344" cy="88" r="3" fill="var(--accent)"/>
        <text x="96" y="178">J2</text><text x="424" y="67">J4</text><text x="389" y="280">J1</text>
        <text x="435" y="311">X</text><text x="263" y="374">Y</text><text x="102" y="87">Z</text>
      </g>
    </svg>`
  const scene = (label = '机械臂工作空间', compact = false) => `<section class="scene ${compact ? 'scene-compact' : ''}"><div class="scene-top"><span class="live-tag"><i></i> ${label}</span><span class="scene-code">T3 / 06 AXIS</span></div>${robot()}<div class="scene-bottom"><span><i class="status-dot"></i> <span data-robot-status>工作姿态</span></span><span>示意视图 · 本地演示</span></div></section>`
  return { icon, escape, button, command, quick, heading, field, nodeSelect, limits, names, styles, scene }
})()
