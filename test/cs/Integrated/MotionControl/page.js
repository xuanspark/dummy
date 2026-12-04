window.PreviewPage = {
  render(state) {
    const U = window.UI
    return `
      <div class="motion-layout">
        <section class="panel motion-actions">
          ${U.heading('01', '设备操作', '机械臂 / 手爪 / 命令模式')}
          <div class="motion-command-line">
            ${[
              ['START', '启动机械臂', '!START', 'green'],
              ['CLOSE', '关闭机械臂', '!CLOSE', 'purple'],
              ['HOME', '工作姿态', '!HOME', 'blue'],
              ['RESET', '回零点姿态', '!RESET', 'gray'],
              ['HD EN', '使能手爪', '!HD_EN', 'teal'],
              ['HD DIS', '失能手爪', '!HD_DIS', 'orange'],
            ].map((item) => U.quick(...item)).join('')}
            <div class="command-mode">
              <div class="cmd-field">
                <span class="cmd-field-label"><b>CMDMODE</b><span>命令模式</span></span>
                <select id="command-mode" aria-label="命令模式"><option value="1">1 · 顺序点位</option><option value="2">2 · 可中断点位</option><option value="3">3 · 连续轨迹</option><option value="4">4 · 电机调参</option></select>
              </div>
            </div>
          </div>
          <div class="hand-control-line">
            <div class="hand-buttons">${U.quick('HD O', '张开手爪', '!HD_O', 'teal')}${U.quick('HD C', '闭合手爪', '!HD_C', 'blue')}</div>
            <span class="line-sep"></span>
            <div class="hand-setting-group">
              <button type="button" class="button soft hand-position-button" data-action="hand-position"><b>HD_POS</b><span>设置开度</span></button>
              <div class="unit-input"><input id="hand-value" type="number" min="0" max="100" step="1" required value="${state.hand}" aria-label="手爪开度数值"><span>%</span></div>
              <input id="hand-position" type="range" min="0" max="100" value="${state.hand}" aria-label="手爪开度 J7 · 0～100%" title="手爪开度 J7 · 0～100%" style="--progress:${state.hand}%">
            </div>
            ${U.button('执行全部关节', 'move-all', 'play', 'primary')}
          </div>
        </section>
        <section class="panel joints-panel">
          ${U.heading('02', '关节运动控制', '滑动调节或输入目标角度，再点击执行')}
          <div class="joint-column-labels"><span>关节</span><span>目标角度调节</span><span>角度参数</span><span>执行</span></div>
          <div class="joint-rows">
            ${U.limits.map((limit, index) => `
              <div class="joint-row">
                <div class="joint-name"><span class="joint-id" title="${U.names[index]}" aria-label="J${index + 1} ${U.names[index]}">J${index + 1}</span></div>
                <div class="joint-slider"><span>${limit[0]}°</span><input type="range" data-axis="${index}" aria-label="J${index + 1} 滑条" min="${limit[0]}" max="${limit[1]}" step=".1" value="${state.target[index]}" style="--progress:${(state.target[index] - limit[0]) / (limit[1] - limit[0]) * 100}%"><span>${limit[1]}°</span></div>
                <div class="unit-input"><input type="number" data-axis="${index}" aria-label="J${index + 1} 目标角度" min="${limit[0]}" max="${limit[1]}" step=".1" value="${state.target[index]}" required><span>°</span></div>
                ${U.button('执行', 'move-joint', 'play', 'joint-go', `data-axis="${index}"`)}
              </div>`).join('')}
          </div>
        </section>
      </div>`
  },
}

window.PreviewPages ??= {}
window.PreviewPages.MotionControl = window.PreviewPage
