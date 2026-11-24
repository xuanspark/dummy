window.PreviewPage = {
  render(state) {
    const U = window.UI
    const program = state.programs[state.programIndex]
    const point = program.points[state.pointIndex]
    const library = `<aside class="program-library panel">
      <div class="library-head">
      <span>程序库</span>${U.button('新建', 'new-program', 'plus', 'quiet')}</div>
      <div class="library-search">${U.icon('folder')}<span>我的示教程序</span>
      <b>${String(state.programs.length).padStart(2, '0')}</b>
      </div>
      <div class="program-list">${state.programs.map((item, index) => `<button class="program-item ${index === state.programIndex ? 'selected' : ''}" data-action="select-program" data-index="${index}">
      <span class="program-icon">${U.icon('layers')}</span>
      <span>
      <b>${U.escape(item.name)}</b>
      <small>${item.points.length} 个点位 · 本地程序</small>
      </span>${U.icon('chevron')}</button>`).join('')}</div>
      <div class="library-bottom">
      <span class="library-count">${String(state.programs.length).padStart(2, '0')}<small>个程序</small>
      </span>
      <p>把复杂动作，<br>变成可重复的流程。</p>${U.icon('layers')}</div>
      </aside>`
    const toolbar = `<section class="teach-toolbar panel">
      <div>
      <span class="mode-indicator ${state.teaching ? 'recording' : ''}">
      </span>
      <div>
      <b>${state.teaching ? '拖动示教已开启' : '编辑示教'}</b>
      <span>${state.teaching ? '采集模拟位置，记录你的动作' : '手动编排点位与动作顺序'}</span>
      </div>
      </div>
      <div class="teach-mode-buttons">${U.button('进入示教', 'teach-on', 'hand', state.teaching ? 'quiet' : 'primary', state.teaching ? 'disabled' : '')}${U.button('退出示教', 'teach-off', '', 'quiet', !state.teaching ? 'disabled' : '')}${U.button('记录位置', 'record-point', 'target', 'quiet', !state.teaching ? 'disabled' : '')}</div>
      </section>`
    const sequence = `<section class="sequence-panel panel">
      <div class="sequence-heading">
      <div class="eyebrow">程序编排 <span>/</span> ${String(program.points.length).padStart(2, '0')} 个点位</div>
      <span class="mini-badge">${state.dirty ? '未保存' : '本地草稿'}</span>
      </div>
      <label class="program-name">
      <input id="program-name" value="${U.escape(program.name)}" maxlength="60" aria-label="程序名称" ${state.playing ? 'disabled' : ''}>${U.icon('layers')}</label>
      <p class="sequence-description">选择一个点位，编辑关节位置与手爪动作。</p>
      <div class="sequence-track">${program.points.map((item, index) => `<button class="sequence-point ${index === state.pointIndex ? 'selected' : ''} ${state.playing && index === state.pointIndex ? 'playing' : ''}" data-action="select-point" data-index="${index}" ${state.playing ? 'disabled' : ''}>
      <span class="point-step">${String(index + 1).padStart(2, '0')}</span>
      <span class="point-description">
      <b>${['起始姿态', '抓取位置', '放置位置'][index] || `示教点 ${index + 1}`}</b>
      <small>${item.joints.slice(0, 3).map((value) => value ?? '—').join('° / ')}°</small>
      </span>
      <span class="point-time">${Number(item.duration).toFixed(1)} <small>s</small>
      </span>${U.icon('chevron')}</button>`).join('')}<button class="add-point" data-action="add-point" ${state.playing ? 'disabled' : ''}>${U.icon('plus')} 添加示教点</button>
      </div>
      <div class="sequence-bottom">
      <span>${U.icon('clock')} 预计 ${program.points.reduce((sum, item) => sum + Number(item.duration || 0), 0).toFixed(1)} 秒</span>
      <span>${U.icon('layers')} ${program.points.length} 个动作</span>
      </div>
      <div class="sequence-actions">${U.button('保存程序', 'save-program', 'save', 'quiet', state.playing ? 'disabled' : '')}${U.button(state.playing ? '正在回放' : '回放程序', 'play-program', 'play', 'primary', state.playing || state.teaching ? 'disabled' : '')}</div>
      </section>`
    const inspector = `<section class="point-inspector panel">
      <div class="inspector-heading">
      <span class="point-emblem">${String(state.pointIndex + 1).padStart(2, '0')}</span>
      <div>
      <span class="eyebrow">点位详情</span>
      <h2>编辑示教点 ${state.pointIndex + 1}</h2>
      </div>
      <span class="mini-badge">${state.playing ? '回放中' : '可编辑'}</span>
      </div>
      <fieldset ${state.playing ? 'disabled' : ''}>
      <div class="point-axis-grid">${U.limits.map((limit, index) => `<label class="point-axis">
      <span>
      <b>J${index + 1}</b>${U.names[index]}</span>
      <div>
      <input data-point-axis="${index}" aria-label="示教 J${index + 1}" type="number" min="${limit[0]}" max="${limit[1]}" step="0.1" required value="${point.joints[index] ?? ''}">
      <small>°</small>
      </div>
      </label>`).join('')}</div>
      <div class="point-extra">${U.field('J7 · 手爪开度 %', 'point-hand', point.hand, 0, 100)}${U.field('运行时间 / 秒', 'point-duration', point.duration, .1, 60, .1)}</div>
      </fieldset>
      <div class="point-inspector-footer">
      <span>${U.icon('target')} 绝对关节位置</span>${U.button('预览此点位', 'run-point', 'play', 'quiet', state.playing || state.teaching ? 'disabled' : '')}</div>
      </section>`
    const monitor = `<section class="teach-monitor">${U.scene('点位空间预览', true)}<div class="monitor-caption">
      <span>${U.icon('target')} 当前选中</span>
      <b>点位 ${String(state.pointIndex + 1).padStart(2, '0')}</b>
      </div>
      </section>`
    const playback = `<section class="playback-panel panel">
      <div>
      <span class="eyebrow">流程预览</span>
      <strong>${String(state.pointIndex + 1).padStart(2, '0')}<small> / ${String(program.points.length).padStart(2, '0')}</small>
      </strong>
      </div>
      <div class="playback-progress">
      <span style="width:${(state.pointIndex + 1) / program.points.length * 100}%">
      </span>
      </div>
      <div class="playback-controls">${U.button('暂停', 'pause', 'pause', 'quiet')}${U.button('继续', 'resume', 'play', 'quiet')}${U.button('停止', 'stop', 'stop', 'quiet')}</div>
      <p>本地动画演示，未连接真实设备。</p>
      </section>`
    const order = {
      1: `${toolbar}${library}${sequence}${inspector}${monitor}${playback}`,
      2: `${toolbar}${monitor}${playback}${library}${sequence}${inspector}`,
      3: `${toolbar}${library}${sequence}${inspector}${monitor}${playback}`,
      4: `${toolbar}${monitor}${sequence}${library}${inspector}${playback}`,
      5: `${toolbar}${library}${sequence}${monitor}${inspector}${playback}`,
    }
    return `<div class="teach-layout">${order[state.variant]}</div>`
  },
}
