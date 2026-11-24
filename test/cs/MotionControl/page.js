window.PreviewPage = {
  render(state) {
    const U = window.UI
    const actions = `<section class="motion-actions panel">${U.heading('01', '设备操作', '操作前确认工作空间')}<div class="action-grid">${[
      ['启动机械臂','!START','play'],['关闭机械臂','!CLOSE','stop'],['工作姿态','!HOME','arm'],['回零点姿态','!RESET','refresh'],
    ].map((item) => U.command(...item)).join('')}</div>
      </section>`
    const joints = `<section class="joints-panel panel">${U.heading('02', '关节控制', '角度单位 °')}<div class="joint-cards">${U.limits.map((limit, index) => `<article class="joint-control">
      <div class="joint-head">
      <span class="joint-id">J${index + 1}</span>
      <div>
      <b>${U.names[index]}</b>
      <span>当前 <output data-current="${index}">${state.joints[index].toFixed(1)}°</output>
      </span>
      </div>
      <span class="joint-indicator">
      </span>
      </div>
      <div class="joint-value">
      <input type="number" data-axis="${index}" aria-label="J${index + 1} 目标角度" min="${limit[0]}" max="${limit[1]}" step="0.1" value="${state.target[index]}" required>
      <span>°</span>
      </div>
      <input class="joint-range" type="range" data-axis="${index}" aria-label="J${index + 1} 滑条" min="${limit[0]}" max="${limit[1]}" step="0.1" value="${state.target[index]}" style="--progress:${(state.target[index] - limit[0]) / (limit[1] - limit[0]) * 100}%">
      <div class="joint-bottom">
      <span>${limit[0]}° <i>—</i> ${limit[1]}°</span>${U.button('执行', 'move-joint', 'arrow', 'joint-go', `data-axis="${index}"`)}</div>
      </article>`).join('')}</div>
      <div class="joint-actions">${U.button('读取当前位置', 'read-position', 'refresh', 'quiet')}${U.button('执行全部关节', 'move-all', 'play', 'primary')}</div>
      </section>`
    const scene = `<div class="motion-scene">${U.scene()}<div class="scene-metrics">
      <div>
      <span>当前坐标系</span>
      <strong>基坐标系</strong>
      </div>
      <div>
      <span>活动关节</span>
      <strong>6 <small>/ 6</small>
      </strong>
      </div>
      <div>
      <span>运行状态</span>
      <strong class="accent-text" data-robot-status>准备就绪</strong>
      </div>
      </div>
      </div>`
    const hand = `<section class="hand-panel panel">${U.heading('03', '末端手爪', 'J7')}<div class="hand-visual">${U.icon('hand')}<div>
      <span>目标开度</span>
      <strong data-hand-value>50%</strong>
      </div>
      <span class="mini-badge">就绪</span>
      </div>
      <input id="hand-position" aria-label="手爪开度" type="range" min="0" max="100" value="50">
      <div class="hand-actions">${U.command('张开','!HD_O','plus')}${U.command('闭合','!HD_C','hand')}</div>
      <div class="mini-actions">${U.button('使能', '', '', 'quiet', 'data-command="!HD_EN"')}${U.button('失能', '', '', 'quiet', 'data-command="!HD_DIS"')}${U.button('设置开度', 'hand-position', 'check', 'primary')}</div>
      </section>`
    const mode = `
      <section class="mode-panel panel">
        ${U.heading('04', '运动参数')}
        <label class="field">
          <span>命令模式</span>
          <select id="command-mode">
            <option value="1">顺序点位</option>
            <option value="2">可中断点位</option>
            <option value="3">连续轨迹</option>
            <option value="4">电机调参</option>
          </select>
        </label>
        <div class="speed-control">
          <span>运动速度 · 示例</span>
          <strong>5 <small>°/s</small>
      </strong>
          <div class="speed-bars">
            ${Array.from({ length: 22 }, (_, i) => `<i class="${i < 8 ? 'filled' : ''}">
      </i>`).join('')}
          </div>
        </div>
        ${U.button('应用命令模式', 'command-mode', 'check', 'quiet full-width')}
        <p class="panel-note">${U.icon('shield')} 所有操作均为界面演示</p>
      </section>`
    const telemetry = `<section class="telemetry-panel">
      <div>
      <span>在线关节</span>
      <b>06 <small>/ 06</small>
      </b>
      </div>
      <div>
      <span>运行模式</span>
      <b>手动控制</b>
      </div>
      <div>
      <span>控制周期</span>
      <b>20 <small>ms · 示例</small>
      </b>
      </div>
      <div class="telemetry-line">
      <span>运动状态</span>
      <svg viewBox="0 0 170 35" aria-hidden="true">
      <path d="M0 26h22l6-7 8 12 9-23 9 20 8-8h16l9-11 8 19 7-7h25l8 6 8-13 8 8h19"/>
      </svg>
      </div>
      </section>`
    const order = {
      1: `${scene}${joints}${actions}${hand}${mode}${telemetry}`,
      2: `${telemetry}${actions}${scene}${joints}${hand}${mode}`,
      3: `${actions}${scene}${joints}${mode}${hand}${telemetry}`,
      4: `${scene}${actions}${hand}${mode}${joints}${telemetry}`,
      5: `${joints}${scene}${hand}${mode}${actions}${telemetry}`,
    }
    return `<div class="motion-layout">${order[state.variant]}</div>`
  },
}
