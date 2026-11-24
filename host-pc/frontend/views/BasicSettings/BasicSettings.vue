<script src="./BasicSettings.js"></script>

<template>
  <section aria-label="基础配置命令面板">
    <div class="settings-matrix">
      <button v-for="item in queries" :key="item.command" class="matrix-command" :disabled="state.busy" @click="send(item.command)">
        <span>{{ item.label }}</span>
        <code>{{ item.command }}</code>
      </button>
      <label class="matrix-cell span-two">节点
        <select v-model="onlineNode" aria-label="在线查询节点">
          <option value="">全部节点</option>
          <option v-for="node in 7" :key="node" :value="node">节点 {{ node }}</option>
        </select>
      </label>

      <button class="matrix-command" @click="send(`#GETLIMIT ${limitQuery.node} ${limitQuery.parameter}`)"><span>查询运动限制</span><code>#GETLIMIT</code></button>
      <label class="matrix-cell">节点
        <select v-model="limitQuery.node" aria-label="限制查询节点"><option value="all">全部节点</option><option v-for="node in 7" :key="node" :value="node">节点 {{ node }}</option></select>
      </label>
      <label class="matrix-cell">参数
        <select v-model="limitQuery.parameter" aria-label="限制查询参数" :disabled="limitQuery.node === 'all'"><option value="">全部参数</option><option v-for="item in limitParameters" :key="item" :value="item">{{ item }}</option></select>
      </label>
      <div class="matrix-cell span-two quiet-cell">读取节点的运动参数</div>
      <button class="matrix-command" @click="queryPid"><span>查询 PIDV</span><code>#GETPID</code></button>
      <label class="matrix-cell">节点
        <select v-model="pidQuery.node" aria-label="PIDV 查询节点"><option value="all">全部节点</option><option v-for="node in 7" :key="node" :value="node">节点 {{ node }}</option></select>
      </label>
      <label class="matrix-cell">参数
        <select v-model="pidQuery.parameter" aria-label="PIDV 查询参数" :disabled="pidQuery.node === 'all'"><option value="">全部参数</option><option v-for="item in pidParameters" :key="item" :value="item">{{ item }}</option></select>
      </label>

      <button class="matrix-command" @click="send('!CALIBRATION')"><span>零点标定</span><code>!CALIBRATION</code></button>
      <button class="matrix-command" @click="send(`#OFFSET_J ${offsetNode}`)"><span>设置零点偏移</span><code>#OFFSET_J</code></button>
      <label class="matrix-cell">节点
        <select v-model="offsetNode" aria-label="零点偏移节点"><option value="all">全部节点</option><option v-for="node in 7" :key="node" :value="node">节点 {{ node }}</option></select>
      </label>
      <button class="matrix-command" @click="send('!HD_ZERO')"><span>手爪零点标定</span><code>!HD_ZERO</code></button>
      <button class="matrix-command" @click="sendCurrent"><span>设置手爪电流</span><code>!HD_I</code></button>
      <label class="matrix-cell">电流（A）<input v-model.number="handCurrent" aria-label="手爪电流" type="number" min="0.01" max="2" step="0.01"></label>
      <button class="matrix-command" @click="send(`#REBOOT ${rebootNode}`)"><span>重启设备</span><code>#REBOOT</code></button>
      <label class="matrix-cell">节点
        <select v-model="rebootNode" aria-label="重启节点"><option value="0">主控</option><option v-for="node in 7" :key="node" :value="node">节点 {{ node }}</option></select>
      </label>

      <div class="matrix-cell quiet-cell">运动参数</div>
      <button class="matrix-command" @click="setLimit"><span>设置运动限制</span><code>#SETLIMIT</code></button>
      <label class="matrix-cell">节点
        <select v-model="limitWrite.node" aria-label="设置限制节点"><option v-for="node in 7" :key="node" :value="node">节点 {{ node }}</option></select>
      </label>
      <label class="matrix-cell">参数
        <select v-model="limitWrite.parameter" aria-label="设置限制参数"><option value="all">整组参数</option><option v-for="item in limitParameters" :key="item" :value="item">{{ item }}</option></select>
      </label>
      <label v-for="(item, index) in limitParameters" :key="item" class="matrix-cell">{{ limitWrite.parameter === 'all' ? item : index === 0 ? '参数值' : '无需填写' }}
        <input v-model.number="limitWrite.values[index]" :aria-label="`限制数值 ${index + 1}`" type="number" step="any" :disabled="limitWrite.parameter !== 'all' && index > 0">
      </label>
      <div class="matrix-cell quiet-cell">节点 1～7</div>

      <button class="matrix-command" @click="setPid"><span>设置控制参数</span><code>#SETPID</code></button>
      <label class="matrix-cell">节点
        <select v-model="pidWrite.node" aria-label="设置 PIDV 节点"><option v-for="node in 7" :key="node" :value="node">节点 {{ node }}</option></select>
      </label>
      <label class="matrix-cell">参数
        <select v-model="pidWrite.parameter" aria-label="设置 PIDV 参数"><option value="all">整组参数</option><option v-for="item in pidParameters" :key="item" :value="item">{{ item }}</option></select>
      </label>
      <label v-for="(item, index) in pidParameters" :key="item" class="matrix-cell">{{ pidWrite.parameter === 'all' ? item : index === 0 ? '参数值' : '无需填写' }}
        <input v-model.number="pidWrite.values[index]" :aria-label="`PIDV 数值 ${index + 1}`" type="number" step="any" :disabled="pidWrite.parameter !== 'all' && index > 0">
      </label>
      <div class="matrix-cell quiet-cell">调参指令预览</div>

      <button class="matrix-command" @click="send('!RGB_ON')"><span>打开灯光</span><code>!RGB_ON</code></button>
      <button class="matrix-command" @click="send('!RGB_OFF')"><span>关闭灯光</span><code>!RGB_OFF</code></button>
      <button class="matrix-command" @click="send(`!RGB_MODE ${rgb.mode}`)"><span>设置灯效模式</span><code>!RGB_MODE</code></button>
      <label class="matrix-cell">灯效模式
        <select v-model="rgb.mode" aria-label="灯效模式"><option v-for="item in rgbModes" :key="item.value" :value="item.value">{{ item.value }} · {{ item.label }}</option></select>
      </label>
      <button class="matrix-command" @click="sendRgb"><span>设置自定义灯光</span><code>!RGB_CUSTOM</code></button>
      <label v-for="channel in ['r', 'g', 'b']" :key="channel" class="matrix-cell">数值 {{ channel.toUpperCase() }}
        <input v-model.number="rgb[channel]" :aria-label="`灯光 ${channel.toUpperCase()}`" type="number" min="0" max="255" step="1">
      </label>
    </div>
    <details class="preferences">
      <summary>示教偏好与软件限位</summary>
      <form class="preferences-form" @submit.prevent="save">
        <label class="field-label">编辑限速<input v-model.number="settings.edit_speed_limit" type="number" min="0.1" max="100" step="0.1" required></label>
        <label class="field-label">采样间隔（毫秒）<input v-model.number="settings.record_interval_ms" type="number" min="50" max="10000" step="1" required></label>
        <label class="field-label">静止阈值（度）<input v-model.number="settings.still_threshold_deg" type="number" min="0.01" max="10" step="0.01" required></label>
        <button class="command-button" type="submit" :disabled="state.busy">保存设置</button>
        <button class="command-button" type="button" :disabled="state.busy" @click="load">重新读取</button>
      </form>
      <p class="muted">采样间隔和静止阈值仅保存配置；当前支持手动记录点位。</p>
      <p class="limit-list"><span v-for="(limit, index) in limits" :key="index">J{{ index + 1 }}：{{ limit[0] }}° ～ {{ limit[1] }}°</span></p>
    </details>
  </section>
</template>

<style scoped src="./BasicSettings.css"></style>
