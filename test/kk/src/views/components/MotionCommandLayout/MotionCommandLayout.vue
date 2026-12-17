<script src="./MotionCommandLayout.js"></script>

<template>
  <div class="motion-command-layout" role="group" aria-label="运动控制命令预览">
    <div class="motion-command-row motion-command-row--status" role="group" aria-label="状态查询与命令模式">
      <button v-for="item in statusCommands" :key="item.command" class="motion-command-button" type="button" @click="run(item.command, item.label)">
        <span class="motion-command-code">{{ item.command }}</span>
        <span class="motion-command-label">{{ item.label }}</span>
      </button>
      <label class="motion-command-field">
        <span class="motion-command-field-label">模式</span>
        <select v-model.number="commandMode" class="motion-command-select" aria-label="命令模式">
          <option v-for="item in commandModes" :key="item.value" :value="item.value">{{ item.value }} · {{ item.label }}</option>
        </select>
      </label>
      <button class="motion-command-button motion-command-button--accent" type="button" @click="setCommandMode">
        <span class="motion-command-code">#CMDMODE</span>
        <span class="motion-command-label">设置模式</span>
      </button>
    </div>

    <div class="motion-command-row motion-command-row--calibration" role="group" aria-label="标定与维护">
      <button class="motion-command-button" type="button" @click="run('!CALIBRATION', '零点标定')">
        <span class="motion-command-code">!CALIBRATION</span>
        <span class="motion-command-label">零点标定</span>
      </button>
      <button class="motion-command-button" type="button" @click="run('#OFFSET_J ' + offsetNode, '保存零点')">
        <span class="motion-command-code">#OFFSET_J</span>
        <span class="motion-command-label">保存零点</span>
      </button>
      <label class="motion-command-field">
        <span class="motion-command-field-label">节点</span>
        <select v-model="offsetNode" class="motion-command-select" aria-label="零点节点">
          <option value="all">全部节点</option>
          <option v-for="node in nodes" :key="node" :value="String(node)">J{{ node }}</option>
        </select>
      </label>
      <button class="motion-command-button" type="button" @click="run('!HD_ZERO', '手爪零点标定')">
        <span class="motion-command-code">!HD_ZERO</span>
        <span class="motion-command-label">手爪零点</span>
      </button>
      <label class="motion-command-field">
        <span class="motion-command-field-label">A</span>
        <input v-model.number="handCurrent" class="motion-command-input" aria-label="手爪电流" type="number" min="0.001" max="2" step="0.01">
      </label>
      <button class="motion-command-button" type="button" @click="setHandCurrent">
        <span class="motion-command-code">!HD_I</span>
        <span class="motion-command-label">设置电流</span>
      </button>
      <label class="motion-command-field">
        <span class="motion-command-field-label">节点</span>
        <select v-model.number="rebootNode" class="motion-command-select" aria-label="重启节点">
          <option :value="0">主控</option>
          <option v-for="node in nodes" :key="node" :value="node">J{{ node }}</option>
        </select>
      </label>
      <button class="motion-command-button motion-command-button--danger" type="button" @click="run('#REBOOT ' + rebootNode, '重启设备')">
        <span class="motion-command-code">#REBOOT</span>
        <span class="motion-command-label">重启设备</span>
      </button>
    </div>

    <div class="motion-command-row motion-command-row--parameters" role="group" aria-label="运动限制与 PID 参数">
      <span class="motion-command-caption">运动限制</span>
      <label class="motion-command-field">
        <span class="motion-command-field-label">节点</span>
        <select v-model.number="limitNode" class="motion-command-select" aria-label="限制节点">
          <option v-for="node in nodes" :key="node" :value="node">J{{ node }}</option>
        </select>
      </label>
      <label class="motion-command-field">
        <span class="motion-command-field-label">ACC</span>
        <input v-model.number="limitValues.acc" class="motion-command-input" aria-label="加速度" type="number" min="0.001" max="1000" step="any">
      </label>
      <label class="motion-command-field">
        <span class="motion-command-field-label">SPEED</span>
        <input v-model.number="limitValues.speed" class="motion-command-input" aria-label="速度上限" type="number" min="0" max="30" step="any">
      </label>
      <label class="motion-command-field">
        <span class="motion-command-field-label">CURRENT</span>
        <input v-model.number="limitValues.current" class="motion-command-input" aria-label="电流上限" type="number" min="0.001" max="3.3" step="any">
      </label>
      <button class="motion-command-button motion-command-button--accent" type="button" @click="setLimits">
        <span class="motion-command-code">#SETLIMIT</span>
        <span class="motion-command-label">写入限制</span>
      </button>
      <span class="motion-command-caption">PID</span>
      <label class="motion-command-field">
        <span class="motion-command-field-label">KP</span>
        <input v-model.number="pidValues.kp" class="motion-command-input" aria-label="KP" type="number" min="0" step="any">
      </label>
      <label class="motion-command-field">
        <span class="motion-command-field-label">KI</span>
        <input v-model.number="pidValues.ki" class="motion-command-input" aria-label="KI" type="number" min="0" step="any">
      </label>
      <label class="motion-command-field">
        <span class="motion-command-field-label">KD</span>
        <input v-model.number="pidValues.kd" class="motion-command-input" aria-label="KD" type="number" min="0" step="any">
      </label>
      <label class="motion-command-field">
        <span class="motion-command-field-label">KV</span>
        <input v-model.number="pidValues.kv" class="motion-command-input" aria-label="KV" type="number" min="0" step="any">
      </label>
      <button class="motion-command-button motion-command-button--accent" type="button" @click="setPid">
        <span class="motion-command-code">#SETPID</span>
        <span class="motion-command-label">写入 PID</span>
      </button>
    </div>

    <div class="motion-command-row motion-command-row--queries" role="group" aria-label="节点与参数查询">
      <button class="motion-command-button" type="button" @click="run('#ONLINE' + (queryNode ? ' ' + queryNode : ''), '查询节点状态')">
        <span class="motion-command-code">#ONLINE</span>
        <span class="motion-command-label">查询节点</span>
      </button>
      <label class="motion-command-field">
        <span class="motion-command-field-label">节点</span>
        <select v-model="queryNode" class="motion-command-select" aria-label="查询节点">
          <option value="">全部节点</option>
          <option v-for="node in nodes" :key="node" :value="String(node)">J{{ node }}</option>
        </select>
      </label>
      <button class="motion-command-button" type="button" @click="run('#GETLIMIT ' + limitNode, '查询运动限制')">
        <span class="motion-command-code">#GETLIMIT</span>
        <span class="motion-command-label">查运动限制</span>
      </button>
      <button class="motion-command-button" type="button" @click="run('#GETPID ' + limitNode, '查 PID')">
        <span class="motion-command-code">#GETPID</span>
        <span class="motion-command-label">查 PID</span>
      </button>
      <button class="motion-command-button" type="button" @click="run('#STATUS', '查询系统状态')">
        <span class="motion-command-code">#STATUS</span>
        <span class="motion-command-label">查系统状态</span>
      </button>
      <span class="motion-command-hint">{{ connected ? '本地连接预览' : '未连接，仅本地预览' }}</span>
    </div>

    <div class="motion-command-row motion-command-row--lighting" role="group" aria-label="RGB 灯光">
      <button class="motion-command-button motion-command-button--success" type="button" @click="run('!RGB_ON', '打开灯光')">
        <span class="motion-command-code">!RGB_ON</span>
        <span class="motion-command-label">开灯</span>
      </button>
      <button class="motion-command-button motion-command-button--danger" type="button" @click="run('!RGB_OFF', '关闭灯光')">
        <span class="motion-command-code">!RGB_OFF</span>
        <span class="motion-command-label">关灯</span>
      </button>
      <label class="motion-command-field">
        <span class="motion-command-field-label">模式</span>
        <select v-model.number="rgbMode" class="motion-command-select" aria-label="灯效模式">
          <option v-for="mode in 12" :key="mode - 1" :value="mode - 1">模式 {{ mode - 1 }}</option>
        </select>
      </label>
      <button class="motion-command-button" type="button" @click="run('!RGB_MODE ' + rgbMode, '设置灯效模式')">
        <span class="motion-command-code">!RGB_MODE</span>
        <span class="motion-command-label">设置模式</span>
      </button>
      <label class="motion-command-field">
        <span class="motion-command-field-label">R</span>
        <input v-model.number="rgb.r" class="motion-command-input motion-command-input--rgb" aria-label="红色" type="number" min="0" max="255" step="1">
      </label>
      <label class="motion-command-field">
        <span class="motion-command-field-label">G</span>
        <input v-model.number="rgb.g" class="motion-command-input motion-command-input--rgb" aria-label="绿色" type="number" min="0" max="255" step="1">
      </label>
      <label class="motion-command-field">
        <span class="motion-command-field-label">B</span>
        <input v-model.number="rgb.b" class="motion-command-input motion-command-input--rgb" aria-label="蓝色" type="number" min="0" max="255" step="1">
      </label>
      <button class="motion-command-button motion-command-button--accent" type="button" @click="setRgb">
        <span class="motion-command-code">!RGB_CUSTOM</span>
        <span class="motion-command-label">自定义颜色</span>
      </button>
    </div>

    <div class="motion-command-row motion-command-row--arm" role="group" aria-label="机械臂启停与姿态">
      <button class="motion-command-button motion-command-button--success" type="button" @click="run('!START', '启动机械臂')">
        <span class="motion-command-code">!START</span>
        <span class="motion-command-label">启动</span>
      </button>
      <button class="motion-command-button motion-command-button--danger" type="button" @click="run('!CLOSE', '休息并失能')">
        <span class="motion-command-code">!CLOSE</span>
        <span class="motion-command-label">休息</span>
      </button>
      <button class="motion-command-button" type="button" @click="run('!HOME', '工作姿态')">
        <span class="motion-command-code">!HOME</span>
        <span class="motion-command-label">工作姿态</span>
      </button>
      <button class="motion-command-button" type="button" @click="run('!RESET', '回零姿态')">
        <span class="motion-command-code">!RESET</span>
        <span class="motion-command-label">回零姿态</span>
      </button>
      <button class="motion-command-button" type="button" @click="run('!HD_EN', '使能手爪')">
        <span class="motion-command-code">!HD_EN</span>
        <span class="motion-command-label">手爪使能</span>
      </button>
      <button class="motion-command-button" type="button" @click="run('!HD_DIS', '失能手爪')">
        <span class="motion-command-code">!HD_DIS</span>
        <span class="motion-command-label">手爪失能</span>
      </button>
    </div>
  </div>
</template>

<style src="./MotionCommandLayout.css"></style>
