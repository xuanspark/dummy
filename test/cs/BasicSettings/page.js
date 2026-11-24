window.PreviewPage = {
  render(state) {
    const U = window.UI
    const overview = `<section class="overview-panel panel">
      <div>
      <div class="eyebrow">设备总览 <span>/</span> T3-001</div>
      <h2>一切就绪。<br>
      <span>开始你的精确控制。</span>
      </h2>
      <p>六轴机械臂 · 固件指令交互预览</p>
      <div class="overview-badges">
      <span>${U.icon('check')} 6 个关节就绪</span>
      <span>${U.icon('shield')} 安全范围已设置</span>
      </div>
      </div>
      <div class="overview-emblem">${U.icon('arm')}</div>
      <div class="overview-numbers">
      <div>
      <strong>06<small>轴</small>
      </strong>
      <span>关节在线</span>
      </div>
      <div>
      <strong>115.2<small>k</small>
      </strong>
      <span>通信波特率</span>
      </div>
      <div>
      <strong>01</strong>
      <span>控制设备</span>
      </div>
      </div>
      </section>`
    const queries = `
      <section class="queries-panel panel" id="queries">
        ${U.heading('01', '状态与查询', '随时了解设备')}
        <div class="query-grid">
          ${[
            ['系统状态', '#STATUS', 'grid'], ['关节位置', '#GETJPOS', 'arm'],
            ['笛卡尔位姿', '#GETLPOS', 'target'], ['当前速度', '#GETSPEED', 'clock'],
            ['命令模式', '#GETCMDMODE', 'layers'], ['节点状态', '#ONLINE', 'plug'],
          ].map((item) => U.command(...item)).join('')}
        </div>
        <label class="query-node inline-field">节点查询范围 ${U.nodeSelect('query-node', true)}</label>
      </section>`
    const limit = `<section class="limit-panel parameter-panel panel" id="limits">${U.heading('02', '运动限制', '设定运行边界')}<div class="parameter-top">
      <label class="inline-field">目标节点 ${U.nodeSelect('limit-node')}</label>
      <select id="limit-parameter" aria-label="查询运动参数">
      <option value="">全部参数</option>
      <option>ACC</option>
      <option>SPEED</option>
      <option>CURRENT</option>
      </select>
      </div>
      <div class="field-grid three">${U.field('加速度 · ACC', 'limit-acc', 10, 0.01, 500, .01)}${U.field('速度 · SPEED', 'limit-speed', 5, .1, 100, .1)}${U.field('电流 · A', 'limit-current', .5, .01, 2, .01)}</div>
      <div class="panel-actions">${U.button('读取参数', 'query-limit', 'refresh', 'quiet')}${U.button('应用限制', 'write-limit', 'check', 'primary')}</div>
      </section>`
    const pid = `<section class="pid-panel parameter-panel panel" id="pid">${U.heading('03', 'PIDV 控制参数', '精准调节响应')}<div class="parameter-top">
      <label class="inline-field">目标节点 ${U.nodeSelect('pid-node')}</label>
      <select id="pid-parameter" aria-label="查询控制参数">
      <option value="">全部参数</option>
      <option>KP</option>
      <option>KI</option>
      <option>KD</option>
      <option>KV</option>
      </select>
      </div>
      <div class="field-grid four">${['KP', 'KI', 'KD', 'KV'].map((key, index) => U.field(key, 'pid-' + key.toLowerCase(), [30, 0, 20, 0][index], 0, 10000, .1)).join('')}</div>
      <div class="panel-actions">${U.button('读取参数', 'query-pid', 'refresh', 'quiet')}${U.button('应用参数', 'write-pid', 'check', 'primary')}</div>
      </section>`
    const lightModes = ['关闭', '红色常亮', '橙色常亮', '黄色常亮', '绿色常亮', '青色常亮', '蓝色常亮', '紫色常亮', '自定义 RGB', '彩虹流水', '白色呼吸', '自动跟随工作状态']
    const lighting = `
      <section class="lighting-panel rgb-panel panel" id="lighting">
        ${U.heading('04', '灯光与反馈', 'RGB')}
        <div class="light-preview">
          <div class="rgb-swatch" style="--light:rgb(100,130,255)">
      </div>
          <div>
            <b>为设备点亮状态</b>
            <p>自定义你的工作氛围</p>
            <div class="mini-actions">
              ${U.button('开启', '', '', 'quiet', 'data-command="!RGB_ON"')}
              ${U.button('关闭', '', '', 'quiet', 'data-command="!RGB_OFF"')}
            </div>
          </div>
        </div>
        <div class="field-grid three">
          ${U.field('红 · R', 'rgb-r', 100, 0, 255)}
          ${U.field('绿 · G', 'rgb-g', 130, 0, 255)}
          ${U.field('蓝 · B', 'rgb-b', 255, 0, 255)}
        </div>
        <div class="rgb-controls">
          <select id="rgb-mode" aria-label="灯效模式">
            ${lightModes.map((name, index) => `<option value="${index}" ${index === 11 ? 'selected' : ''}>${String(index).padStart(2, '0')} · ${name}</option>`).join('')}
          </select>
          ${U.button('设置模式', 'rgb-mode', '', 'quiet')}
        </div>
        ${U.button('应用自定义灯光', 'rgb-apply', 'light', 'primary full-width')}
      </section>`
    const maintenance = `<section class="maintenance-panel panel" id="maintenance">${U.heading('05', '标定与维护')}<div class="maintenance-grid">${U.command('机械臂零点标定', '!CALIBRATION', 'target')}${U.command('手爪零点标定', '!HD_ZERO', 'hand')}</div>
      <div class="maintenance-controls">
      <label class="inline-field">选择节点 ${U.nodeSelect('maintenance-node')}</label>
      <div class="mini-actions">${U.button('保存零点偏移', 'offset', 'target', 'quiet')}${U.button('重启设备', 'reboot', 'refresh', 'quiet')}</div>
      </div>
      <div class="current-controls">${U.field('手爪动作电流 / A', 'hand-current', .5, .01, 2, .01)}${U.button('设置电流', 'hand-current', '', 'quiet')}</div>
      </section>`
    const device = `<div class="device-panel">${U.scene('六轴设备概览', true)}<div class="device-details">
      <div>
      <span>运行模式</span>
      <b>本地演示</b>
      </div>
      <div>
      <span>连接设备</span>
      <b>T3-001</b>
      </div>
      <div>
      <span>控制器状态</span>
      <b class="accent-text">就绪</b>
      </div>
      </div>
      </div>`
    const index = `<aside class="section-index">
      <p>设置目录</p>${[['queries','状态查询'],['limits','运动限制'],['pid','控制参数'],['lighting','灯光反馈'],['maintenance','标定维护']].map(([id, label], i) => `<a href="#${id}">
      <span>0${i + 1}</span>${label}${U.icon('chevron')}</a>`).join('')}<div class="index-note">${U.icon('shield')}<p>参数修改仅演示<br>不会影响真实设备</p>
      </div>
      </aside>`
    const layout = {
      1: `${overview}${queries}${limit}${pid}${device}${lighting}${maintenance}`,
      2: `${device}${queries}${overview}${limit}${pid}${maintenance}${lighting}`,
      3: `${overview}${index}${queries}${limit}${pid}${lighting}${maintenance}${device}`,
      4: `${device}${overview}${queries}${lighting}${limit}${pid}${maintenance}`,
      5: `${index}${overview}${queries}${limit}${pid}${device}${lighting}${maintenance}`,
    }
    return `<div class="settings-layout">${layout[state.variant]}</div>`
  },
}
