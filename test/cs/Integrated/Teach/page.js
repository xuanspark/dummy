window.PreviewPage = {
  render(state) {
    const U = window.UI
    const program = state.programs[state.programIndex]
    const duration = program.points.reduce((sum, point) => sum + (Number(point.duration) || 0), 0)
    return `
      <div class="teach-layout">
        <section class="panel teach-toolbar">
          <div class="teach-actions">
            ${U.quick('TEACH ON', '进入示教', 'teach-on', 'green', state.teaching || state.teachMode === 'edit' || state.playing ? 'disabled' : '')}
            <div class="teach-mode-switch" role="group" aria-label="示教方式">
              <button type="button" class="button teach-mode-button ${!state.teaching ? 'active' : ''}" data-action="teach-edit" ${state.playing ? 'disabled' : ''}>
                <b>EDIT</b><span>编辑示教</span>
              </button>
              <button type="button" class="button teach-mode-button ${state.teaching ? 'active' : ''}" data-action="teach-drag" ${state.playing ? 'disabled' : ''}>
                <b>DRAG</b><span>拖动示教</span>
              </button>
            </div>
            ${U.quick('NEW', '新建程序', 'new-program', 'blue', state.playing ? 'disabled' : '')}
            ${U.quick('TEACH OFF', '退出示教', 'teach-off', 'gray', !state.teaching && state.teachMode !== 'edit' ? 'disabled' : '')}
          </div>
          <div class="teach-mode"><span class="mode-indicator ${state.teaching ? 'recording' : ''}"></span><div><b>${state.teaching ? '拖动示教' : '编辑示教'}</b><small>${state.teaching ? '采集当前模拟位置，追加点位' : '直接编辑各行的关节、手爪和时间'}</small></div></div>
        </section>
        <section class="panel program-workspace">
          <aside class="program-library">
            <div class="library-heading">${U.icon('folder')}<b>示教程序</b><button type="button" class="delete-selected-program" data-action="delete-program" aria-label="删除当前程序" title="删除当前程序" ${state.programs.length <= 1 || state.playing ? 'disabled' : ''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v6m4-6v6"/></svg></button><span>${String(state.programs.length).padStart(2, '0')}</span></div>
            <div class="program-list">
              ${state.programs.map((item, index) => `
                <div class="program-item-wrap">
                  <button class="program-item ${index === state.programIndex ? 'selected' : ''}" data-action="select-program" data-index="${index}" ${state.playing ? 'disabled' : ''}>
                    <span class="program-index">${String(index + 1).padStart(2, '0')}</span><span><b>${U.escape(item.name)}</b></span>${U.icon('chevron')}
                  </button>
                </div>`).join('')}
            </div>
          </aside>
          <div class="program-editor">
            <div class="program-heading">
              <label class="program-name"><span>编辑程序名称</span><input id="program-name" value="${U.escape(program.name)}" maxlength="60" aria-label="程序名称" ${state.playing ? 'disabled' : ''}></label>
              <span class="save-state">${state.dirty ? '未保存' : '本地程序'}</span>
              ${U.quick('SAVE', '保存程序', 'save-program', 'blue', state.playing ? 'disabled' : '')}
            </div>
            <div class="point-sheet">
              <table class="point-table" aria-label="示教点位编辑">
                <colgroup><col class="index-col">${Array.from({length: 7}, () => '<col class="axis-col">').join('')}<col class="duration-col"><col class="run-col"></colgroup>
                <thead><tr><th scope="col">序号</th>${Array.from({length: 6}, (_, i) => `<th scope="col">J${i + 1}<small>角度 °</small></th>`).join('')}<th scope="col">J7<small>开度 %</small></th><th scope="col">运行时间<small>秒</small></th><th scope="col">执行</th></tr></thead>
                <tbody>
                  ${program.points.map((point, row) => `
                    <tr class="point-row ${row === state.pointIndex ? 'selected' : ''} ${state.playing && row === state.pointIndex ? 'playing' : ''}" data-row="${row}">
                      <td><button class="row-index" data-action="select-point" data-index="${row}" aria-label="选择点位 ${row + 1}" ${state.playing ? 'disabled' : ''}>${String(row + 1).padStart(2, '0')}</button></td>
                      ${U.limits.map((limit, axis) => `<td><input type="number" data-point-axis="${axis}" data-row="${row}" aria-label="点位 ${row + 1} J${axis + 1}" min="${limit[0]}" max="${limit[1]}" step=".1" required value="${point.joints[axis] ?? ''}" ${state.playing || state.teaching ? 'disabled' : ''}></td>`).join('')}
                      <td><input type="number" data-point-field="hand" data-row="${row}" aria-label="点位 ${row + 1} J7" min="0" max="100" step="1" required value="${point.hand ?? ''}" ${state.playing || state.teaching ? 'disabled' : ''}></td>
                      <td><input type="number" data-point-field="duration" data-row="${row}" aria-label="点位 ${row + 1} 运行时间" min=".1" max="60" step=".1" required value="${point.duration ?? ''}" ${state.playing || state.teaching ? 'disabled' : ''}></td>
                      <td>${U.button('执行', 'run-point', 'play', 'point-go', `data-index="${row}" ${state.playing || state.teaching ? 'disabled' : ''}`)}</td>
                    </tr>`).join('')}
                </tbody>
              </table>
              <button class="add-point" data-action="add-point" ${state.playing || state.teaching ? 'disabled' : ''}>${U.icon('plus')} 添加示教点</button>
              <div class="editor-space"><span>按行编排动作，直接修改对应参数</span></div>
            </div>
            <div class="program-footer">
              <div class="program-summary"><span><b data-point-count>${program.points.length}</b> 个点位</span><span>总时长 <b data-duration>${duration.toFixed(1)}</b> 秒</span><label><input type="checkbox" id="loop-playback" ${state.loop ? 'checked' : ''} ${state.playing ? 'disabled' : ''}> 循环</label></div>
            </div>
          </div>
        </section>
        <div class="playback-bar"><span><i class="status-dot"></i><b data-playback-state>${state.playing ? state.paused ? '已暂停' : '运行中' : '待执行'}</b><small>当前点位 ${String(state.pointIndex + 1).padStart(2, '0')} / ${String(program.points.length).padStart(2, '0')}</small></span><div>${U.quick(state.playing ? 'RUNNING' : 'RUN', state.playing ? '回放中' : '运行程序', 'play-program', 'green', state.playing || state.teaching ? 'disabled' : '')}${U.quick('PAUSE', '暂停', 'pause', 'orange')}${U.quick('RESUME', '恢复', 'resume', 'teal')}${U.quick('STOP', '停止', 'stop', 'red')}</div></div>
      </div>`
  },
}

window.PreviewPages ??= {}
window.PreviewPages.Teach = window.PreviewPage
