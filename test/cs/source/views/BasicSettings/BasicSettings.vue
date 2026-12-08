<script src="./BasicSettings.js"></script>

<template>
  <div class="settings-layout">
    <section class="card device-overview">
      <div class="device-art" aria-hidden="true"><Icon name="motion" /><span class="device-orbit"></span></div>
      <span class="eyebrow">DEVICE OVERVIEW</span><h2>T3 六轴机械臂</h2><p>六轴协同 · 独立手爪控制</p>
      <dl class="device-details"><div><dt>连接方式</dt><dd>{{ bench.state.status.simulation ? '软件模拟' : bench.state.health.runtime?.startsWith('ros2') ? 'ROS 2 串口驱动' : '本地串口' }}</dd></div><div><dt>固件版本</dt><dd>{{ bench.state.status.firmware || '等待设备回读' }}</dd></div><div><dt>主控状态</dt><dd>{{ bench.robotName.value }}</dd></div><div><dt>手爪标定</dt><dd>{{ bench.state.status.hand_calibrated ? '已标定' : '待回读' }}</dd></div><div><dt>设备故障</dt><dd>{{ bench.state.status.fault === 'none' ? '无故障' : !bench.state.status.fault || bench.state.status.fault === 'unknown' ? '待回读' : bench.state.status.fault }}</dd></div></dl>
      <div class="device-note"><Icon name="plug" /><span>{{ bench.state.status.connected ? '状态自动更新，指令应答实时记录' : '连接设备后查看真实状态' }}</span></div>
    </section>

    <div class="settings-main">
      <section class="card query-card"><header class="card-header"><h2><span class="section-number">01</span>状态查询</h2><label class="tiny-field">目标节点<select v-model="node" aria-label="查询节点"><option value="all">全部节点</option><option v-for="n in 7" :key="n" :value="n">节点 {{ n }}</option></select></label></header><div class="query-grid"><button v-for="item in queries" :key="item.command" :disabled="!bench.ready.value" @click="query(item.command)"><span class="query-icon"><Icon :name="item.icon" /></span><span><b>{{ item.name }}</b><code>{{ item.command }}</code></span><Icon name="chevron" /></button></div></section>

      <section class="card parameters-card"><header class="card-header"><h2><span class="section-number">02</span>参数管理</h2><label class="tiny-field">写入节点<select v-model.number="writeNode" aria-label="写入节点"><option v-for="n in 7" :key="n" :value="n">节点 {{ n }}</option></select></label></header>
        <div class="parameter-lines">
          <form class="parameter-line" @submit.prevent="send(`#SETLIMIT ${writeNode} ${limit.parameter} ${limit.value}`)"><span class="parameter-label">运动限制<code>#SETLIMIT</code></span><select v-model="limit.parameter" aria-label="运动限制参数"><option value="ACC">加速度 ACC</option><option value="SPEED">速度 SPEED</option><option value="CURRENT">电流 CURRENT</option></select><input v-model.number="limit.value" aria-label="运动限制数值" type="number" :min="limit.parameter === 'CURRENT' ? 0.001 : limit.parameter === 'SPEED' ? 0 : 1 / 51200" :max="limit.parameter === 'CURRENT' ? 3.3 : limit.parameter === 'SPEED' ? 30 : 1000" step="any" required /><button type="button" class="button" :disabled="!bench.ready.value" @click="send(`#GETLIMIT ${node}`)">读取</button><button class="button primary" :disabled="!bench.ready.value">写入</button></form>
          <form class="parameter-line" @submit.prevent="send(`#SETPID ${writeNode} ${pid.parameter} ${pid.value}`)"><span class="parameter-label">控制参数<code>#SETPID</code></span><select v-model="pid.parameter" aria-label="PID 参数"><option v-for="value in ['KP', 'KI', 'KD', 'KV']" :key="value">{{ value }}</option></select><input v-model.number="pid.value" aria-label="PID 数值" type="number" min="0" max="2147483647" step="1" required /><button type="button" class="button" :disabled="!bench.ready.value" @click="send(`#GETPID ${node}`)">读取</button><button class="button primary" :disabled="!bench.ready.value">写入</button></form>
          <form class="parameter-line hand-current" @submit.prevent="send(`!HD_I ${current}`)"><span class="parameter-label">手爪电流<code>!HD_I</code></span><span class="parameter-unit">工作电流 / A</span><input v-model.number="current" type="number" min="0.01" max="2" step="0.01" aria-label="手爪电流" required /><button class="button" :disabled="!bench.ready.value">设置电流</button></form>
        </div>
      </section>

      <section class="card maintenance-card"><header class="card-header"><h2><span class="section-number">03</span>设备维护</h2><small>动作前确认现场条件</small></header><div class="maintenance-actions"><button v-for="item in maintenance" :key="item.command" class="button" :class="item.tone" :disabled="!bench.ready.value" @click="maintain(item.command)">{{ item.name }}</button></div></section>

      <section class="card lighting-card"><header class="card-header"><h2><span class="section-number">04</span>状态灯光</h2><small>RGB / 灯效</small></header><div class="lighting-line"><button class="button" :disabled="!bench.ready.value" @click="send('!RGB_ON')">开启</button><button class="button" :disabled="!bench.ready.value" @click="send('!RGB_OFF')">关闭</button><select v-model.number="light.mode" aria-label="灯光模式"><option v-for="n in 12" :key="n" :value="n - 1">模式 {{ n - 1 }}</option></select><button class="button" :disabled="!bench.ready.value" @click="send(`!RGB_MODE ${light.mode}`)">应用灯效</button><label class="color-picker" title="自定义颜色"><input v-model="light.color" type="color" aria-label="灯光颜色" /></label><button class="button" :disabled="!bench.ready.value" @click="setLight">设置颜色</button></div></section>

      <details class="card settings-preferences"><summary>示教偏好<span>限速与采点参数</span></summary><form @submit.prevent="save"><label>编辑限速<input v-model.number="settings.edit_speed_limit" type="number" min="0.1" max="100" step="0.1" required /></label><label>采样间隔 / ms<input v-model.number="settings.record_interval_ms" type="number" min="50" max="10000" required /></label><label>静止阈值 / °<input v-model.number="settings.still_threshold_deg" type="number" min="0.01" max="10" step="0.01" required /></label><button class="button primary">保存偏好</button></form></details>
    </div>
  </div>
</template>

<style scoped src="./BasicSettings.css"></style>
