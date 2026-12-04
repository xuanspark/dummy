window.PreviewPage = {
  render(state) {
    const U = window.UI
    const commands = [
      ['STATUS', '系统状态', '#STATUS', 'blue'],
      ['GETJPOS', '关节位置', '#GETJPOS', 'blue'],
      ['GETLPOS', '笛卡尔位姿', '#GETLPOS', 'teal'],
      ['GETSPEED', '当前速度', '#GETSPEED', 'teal'],
      ['GETCMDMODE', '命令模式', '#GETCMDMODE', 'purple'],
    ]
    const modes = ['关闭', '红色', '橙色', '黄色', '绿色', '青色', '蓝色', '紫色', '自定义', '彩虹流水', '白色呼吸', '自动模式']
    return `
      <div class="settings-layout">
        <section class="panel query-panel">
          ${U.heading('01', '状态查询', '设备与节点信息')}
          <div class="query-line">
            ${commands.map((item) => U.quick(...item)).join('')}
          </div>
        </section>
        <section class="panel maintenance-panel">
          ${U.heading('02', '零点标定与设备维护')}
          <div class="maintenance-line">
            ${U.quick('CALIB', '零点标定', '!CALIBRATION', 'green')}
            <div class="cmd-field">
              <button type="button" class="cmd-field-label" data-action="offset" title="#OFFSET_J [节点]"><b>OFFSET</b><span>设置零点偏移</span></button>
              <select id="offset-node" aria-label="偏移节点" title="偏移节点"><option value="all">ALL</option>${Array.from({ length: 7 }, (_, n) => `<option value="${n + 1}">J${n + 1}</option>`).join('')}</select>
            </div>
            ${U.quick('HD ZERO', '手爪标定', '!HD_ZERO', 'teal')}
            <div class="cmd-field tone-teal">
              <button type="button" class="cmd-field-label" data-action="hand-current" title="!HD_I [电流]"><b>HD_I</b><span>设置手爪电流</span></button>
              <span class="cmd-field-param">
                <input id="hand-current" name="hand-current" type="number" value="0.5" min="0" max="2" step="0.01" aria-label="手爪电流 / A" title="手爪电流 / A" required>
                <span class="cmd-field-unit">A</span>
              </span>
            </div>
            <div class="cmd-field tone-orange">
              <button type="button" class="cmd-field-label" data-action="reboot" title="#REBOOT [节点]"><b>REBOOT</b><span>重启设备</span></button>
              <select id="reboot-node" aria-label="重启节点" title="重启节点"><option value="">ALL</option><option value="0">REF</option>${Array.from({ length: 7 }, (_, n) => `<option value="${n + 1}">J${n + 1}</option>`).join('')}</select>
            </div>
            <span class="line-sep"></span>
            <div class="query-cmd">
              <button type="button" class="quick tone-blue" data-action="query-limit" title="#GETLIMIT" aria-label="查询运动限制"><b>GETLIMIT</b><span>查询运动限制</span></button>
              ${U.nodeSelect('query-limit-node', true)}
              <select id="limit-parameter" class="query-param" aria-label="查询参数"><option value="">ALL</option><option>ACC</option><option>SPEED</option><option>CURRENT</option></select>
            </div>
            <div class="query-cmd">
              <button type="button" class="quick tone-blue" data-action="query-pid" title="#GETPID" aria-label="查询控制参数"><b>GETPID</b><span>查询控制参数</span></button>
              ${U.nodeSelect('query-pid-node', true)}
              <select id="pid-parameter" class="query-param" aria-label="查询参数"><option value="">ALL</option><option>KP</option><option>KI</option><option>KD</option><option>KV</option></select>
            </div>
          </div>
        </section>
        <section class="panel parameter-panel set-row-panel">
          <div class="set-row">
            <div class="set-cmd">
              <button type="button" class="set-cmd-label" data-action="write-limit" title="#SETLIMIT" aria-label="设置运动限制"><b>SETLIMIT</b><span>设置运动限制</span></button>
              <span class="set-node"><select id="limit-node" aria-label="目标节点"><option value="">ALL</option>${Array.from({ length: 7 }, (_, n) => `<option value="${n + 1}">J${n + 1}</option>`).join('')}</select></span>
              <span class="set-param"><span class="set-plabel">ACC</span><input id="limit-acc" name="limit-acc" type="number" value="10" min=".01" max="500" step=".01"></span>
              <span class="set-param"><span class="set-plabel">SPEED</span><input id="limit-speed" name="limit-speed" type="number" value="5" min=".1" max="100" step=".1"></span>
              <span class="set-param"><span class="set-plabel">CURRENT</span><input id="limit-current" name="limit-current" type="number" value="0.5" min=".01" max="2" step=".01"><span class="set-unit">/A</span></span>
            </div>
            <div class="set-cmd">
              <button type="button" class="set-cmd-label" data-action="write-pid" title="#SETPID" aria-label="设置控制参数"><b>SETPID</b><span>设置控制参数</span></button>
              <span class="set-node"><select id="pid-node" aria-label="目标节点"><option value="">ALL</option>${Array.from({ length: 7 }, (_, n) => `<option value="${n + 1}">J${n + 1}</option>`).join('')}</select></span>
              <span class="set-param"><span class="set-plabel">KP</span><input id="pid-kp" name="pid-kp" type="number" value="30" min="0" max="10000" step=".1"></span>
              <span class="set-param"><span class="set-plabel">KI</span><input id="pid-ki" name="pid-ki" type="number" value="0" min="0" max="10000" step=".1"></span>
              <span class="set-param"><span class="set-plabel">KD</span><input id="pid-kd" name="pid-kd" type="number" value="20" min="0" max="10000" step=".1"></span>
              <span class="set-param"><span class="set-plabel">KV</span><input id="pid-kv" name="pid-kv" type="number" value="0" min="0" max="10000" step=".1"></span>
            </div>
          </div>
        </section>
        <section class="panel rgb-panel">
          ${U.heading('05', '灯光控制', 'RGB 状态反馈')}
          <div class="lighting-line">
            <div class="light-bar">
              <button type="button" class="light-block tone-green" data-command="!RGB_ON" title="!RGB_ON" aria-label="打开灯光"><b>RGB ON</b><span>打开灯光</span></button>
              <button type="button" class="light-block tone-gray" data-command="!RGB_OFF" title="!RGB_OFF" aria-label="关闭灯光"><b>RGB OFF</b><span>关闭灯光</span></button>
              <span class="light-sep"></span>
              <button type="button" class="light-block tone-purple" data-action="rgb-mode" title="!RGB_MODE 模式编号" aria-label="设置灯效模式"><b>MODE</b><span>设置灯效模式</span></button>
              <span class="light-mode"><select id="rgb-mode" aria-label="灯效模式">${modes.map((name, i) => `<option value="${i}" ${i === 11 ? 'selected' : ''}>${i} ${name}</option>`).join('')}</select></span>
            </div>
            <div class="light-bar color-bar">
              <button type="button" class="light-block tone-blue" data-action="rgb-apply" title="!RGB_CUSTOM R G B" aria-label="设置自定义灯光"><b>RGB</b><span>自定义颜色</span></button>
              <span class="light-colors">
                <span class="light-chip r" aria-hidden="true">R</span><input id="rgb-r" name="rgb-r" type="number" value="100" min="0" max="255" step="1" required aria-label="红 R / 0-255">
                <span class="light-chip g" aria-hidden="true">G</span><input id="rgb-g" name="rgb-g" type="number" value="130" min="0" max="255" step="1" required aria-label="绿 G / 0-255">
                <span class="light-chip b" aria-hidden="true">B</span><input id="rgb-b" name="rgb-b" type="number" value="255" min="0" max="255" step="1" required aria-label="蓝 B / 0-255">
                <span class="rgb-swatch" style="--light:rgb(100,130,255)" aria-label="自定义颜色预览"></span>
              </span>
            </div>
            <span class="light-online">
              <button type="button" class="light-block tone-green" data-command="#ONLINE" title="#ONLINE [节点]" aria-label="查询节点状态"><b>ONLINE</b><span>查询节点状态</span></button>
              <span class="light-node"><select id="query-node" aria-label="查询节点" title="查询节点"><option value="all">ALL</option>${Array.from({ length: 7 }, (_, n) => `<option value="${n + 1}">J${n + 1}</option>`).join('')}</select></span>
            </span>
          </div>
        </section>
      </div>`
  },
}

window.PreviewPages ??= {}
window.PreviewPages.BasicSettings = window.PreviewPage
