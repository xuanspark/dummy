window.PreviewPage = {
  render(state) {
    const U = window.UI
    const commands = [
      ['系统状态', '#STATUS', 'grid'],
      ['关节位置', '#GETJPOS', 'arm'],
      ['笛卡尔位姿', '#GETLPOS', 'target'],
      ['当前速度', '#GETSPEED', 'clock'],
      ['命令模式', '#GETCMDMODE', 'layers'],
      ['节点状态', '#ONLINE', 'plug'],
    ]
    const modes = ['关闭', '红色常亮', '橙色常亮', '黄色常亮', '绿色常亮', '青色常亮', '蓝色常亮', '紫色常亮', '自定义 RGB', '彩虹流水', '白色呼吸', '自动跟随工作状态']
    return `
      <div class="settings-layout">
        <section class="panel query-panel">
          ${U.heading('01', '状态查询', '设备与节点信息')}
          <div class="query-line">
            ${commands.map((item) => U.command(...item)).join('')}
            <label class="field"><span>查询节点</span>${U.nodeSelect('query-node', true)}</label>
          </div>
        </section>
        <section class="panel query-parameters">
          <div class="query-group">
            <div class="group-label"><b>查询运动限制</b><code>#GETLIMIT</code></div>
            <label class="field"><span>节点</span>${U.nodeSelect('query-limit-node', true)}</label>
            <label class="field"><span>参数</span><select id="limit-parameter"><option value="">全部参数</option><option>ACC</option><option>SPEED</option><option>CURRENT</option></select></label>
            ${U.button('查询', 'query-limit', 'refresh', 'soft')}
          </div>
          <div class="query-group">
            <div class="group-label"><b>查询控制参数</b><code>#GETPID</code></div>
            <label class="field"><span>节点</span>${U.nodeSelect('query-pid-node', true)}</label>
            <label class="field"><span>参数</span><select id="pid-parameter"><option value="">全部参数</option><option>KP</option><option>KI</option><option>KD</option><option>KV</option></select></label>
            ${U.button('查询', 'query-pid', 'refresh', 'soft')}
          </div>
        </section>
        <section class="panel maintenance-panel">
          ${U.heading('02', '零点标定与设备维护')}
          <div class="maintenance-line">
            ${U.command('零点标定', '!CALIBRATION', 'target')}
            <div class="maintenance-group">
              <label class="field"><span>零点节点</span>${U.nodeSelect('offset-node', true)}</label>
              ${U.button('设置零点偏移', 'offset', '', 'quiet')}
            </div>
            ${U.command('手爪零点标定', '!HD_ZERO', 'hand')}
            <div class="maintenance-group">
              ${U.field('手爪电流 / A', 'hand-current', .5, .01, 2, .01)}
              ${U.button('设置电流', 'hand-current', '', 'quiet')}
            </div>
            <div class="maintenance-group">
              <label class="field"><span>重启节点</span><select id="reboot-node"><option value="">全部设备</option><option value="0">主控 · 0</option>${Array.from({length: 7}, (_, i) => `<option value="${i + 1}">节点 ${i + 1}</option>`).join('')}</select></label>
              ${U.button('重启设备', 'reboot', 'refresh', 'quiet')}
            </div>
          </div>
        </section>
        <section class="panel parameter-panel limit-panel">
          <div class="group-label"><span class="section-number">03</span><b>设置运动限制</b><code>#SETLIMIT</code></div>
          <label class="field"><span>目标节点</span>${U.nodeSelect('limit-node')}</label>
          ${U.field('加速度 · ACC', 'limit-acc', 10, .01, 500, .01)}
          ${U.field('速度 · SPEED', 'limit-speed', 5, .1, 100, .1)}
          ${U.field('电流 · CURRENT / A', 'limit-current', .5, .01, 2, .01)}
          ${U.button(state.variant === 1 ? '设置运动限制' : '应用参数', 'write-limit', 'check', 'primary', 'aria-label="设置运动限制"')}
        </section>
        <section class="panel parameter-panel pid-panel">
          <div class="group-label"><span class="section-number">04</span><b>设置控制参数</b><code>#SETPID</code></div>
          <label class="field"><span>目标节点</span>${U.nodeSelect('pid-node')}</label>
          ${['KP', 'KI', 'KD', 'KV'].map((key, i) => U.field(key, 'pid-' + key.toLowerCase(), [30, 0, 20, 0][i], 0, 10000, .1)).join('')}
          ${U.button(state.variant === 1 ? '设置控制参数' : '应用参数', 'write-pid', 'check', 'primary', 'aria-label="设置控制参数"')}
        </section>
        <section class="panel rgb-panel">
          ${U.heading('05', '灯光控制', 'RGB 状态反馈')}
          <div class="lighting-line">
            <div class="light-actions">${U.command('打开灯光', '!RGB_ON', 'light')}${U.command('关闭灯光', '!RGB_OFF', 'light')}</div>
            <div class="light-mode">
              <label class="field"><span>灯效模式</span><select id="rgb-mode">${modes.map((name, i) => `<option value="${i}" ${i === 11 ? 'selected' : ''}>${i} · ${name}</option>`).join('')}</select></label>
              ${U.button('设置模式', 'rgb-mode', '', 'quiet')}
            </div>
            <div class="custom-light">
              <span class="rgb-swatch" style="--light:rgb(100,130,255)" aria-label="自定义颜色预览"></span>
              ${U.field('红 · R', 'rgb-r', 100, 0, 255)}
              ${U.field('绿 · G', 'rgb-g', 130, 0, 255)}
              ${U.field('蓝 · B', 'rgb-b', 255, 0, 255)}
              ${U.button('设置自定义灯光', 'rgb-apply', 'check', 'primary')}
            </div>
          </div>
        </section>
      </div>`
  },
}

window.PreviewPages ??= {}
window.PreviewPages.BasicSettings = window.PreviewPage
