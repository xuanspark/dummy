<script src="./MotionCommandLayout.js"></script>

<template>
  <div class="motion-command-layout" role="group" aria-label="运动控制命令预览">
    <section class="motion-command-group motion-command-group--query" role="group" aria-label="状态查询与命令模式">
      <button
        v-for="item in statusCommands"
        :key="item.command"
        class="motion-command-button"
        type="button"
        @click="run(item.command, item.label)"
      >
        <span class="motion-command-code">{{ item.command }}</span>
        <span class="motion-command-label">{{ item.label }}</span>
      </button>
      <div class="motion-command-field motion-command-field--mode">
        <button class="motion-command-button motion-command-button--accent" type="button" @click="setCommandMode">
          <span class="motion-command-code">#CMDMODE</span>
          <span class="motion-command-label">命令模式</span>
        </button>
        <select v-model.number="commandMode" class="motion-command-select" aria-label="命令模式">
          <option v-for="item in commandModes" :key="item.value" :value="item.value">{{ item.value }} · {{ item.label }}</option>
        </select>
      </div>
    </section>

    <section class="motion-command-group motion-command-group--maintenance" role="group" aria-label="零点标定与设备维护">
      <button class="motion-command-button motion-command-button--success" type="button" @click="run('!CALIBRATION', '零点标定')">
        <span class="motion-command-code">!CALIB</span>
        <span class="motion-command-label">零点标定</span>
      </button>
      <div class="motion-command-field">
        <button class="motion-command-button motion-command-button--accent" type="button" @click="run('#OFFSET_J ' + offsetNode, '设置零点偏移')">
          <span class="motion-command-code">#OFFSET</span>
          <span class="motion-command-label">设置偏移</span>
        </button>
        <select v-model="offsetNode" class="motion-command-select" aria-label="偏移节点">
          <option value="all">ALL</option>
          <option v-for="node in nodes" :key="node" :value="String(node)">J{{ node }}</option>
        </select>
      </div>
      <button class="motion-command-button" type="button" @click="run('!HD_ZERO', '手爪标定')">
        <span class="motion-command-code">!HD_ZERO</span>
        <span class="motion-command-label">手爪标定</span>
      </button>
      <form class="motion-command-field motion-command-field--current" @submit.prevent="setHandCurrent">
        <button class="motion-command-button motion-command-button--accent" type="submit">
          <span class="motion-command-code">!HD_I</span>
          <span class="motion-command-label">电流</span>
        </button>
        <input v-model.number="handCurrent" class="motion-command-input" aria-label="手爪电流" type="number" min="0.01" max="2" step="0.01">
        <span class="motion-command-unit">A</span>
      </form>
      <div class="motion-command-field">
        <button class="motion-command-button motion-command-button--danger" type="button" @click="run(rebootNode === 'all' ? '#REBOOT' : '#REBOOT ' + rebootNode, '重启设备')">
          <span class="motion-command-code">#REBOOT</span>
          <span class="motion-command-label">重启设备</span>
        </button>
        <select v-model="rebootNode" class="motion-command-select" aria-label="重启节点">
          <option value="all">ALL</option>
          <option value="0">REF</option>
          <option v-for="node in nodes" :key="node" :value="String(node)">J{{ node }}</option>
        </select>
      </div>
      <div class="motion-command-field motion-command-field--parameter-query motion-command-field--limit-query">
        <button class="motion-command-button motion-command-button--accent" type="button" @click="queryParameter('#GETLIMIT', limitQuery)">
          <span class="motion-command-code">#GETLIMIT</span>
          <span class="motion-command-label">查询运动限制</span>
        </button>
        <select v-model="limitQuery.node" class="motion-command-select" aria-label="运动限制查询节点">
          <option value="all">ALL</option>
          <option v-for="node in nodes" :key="node" :value="String(node)">J{{ node }}</option>
        </select>
        <select v-model="limitQuery.parameter" class="motion-command-select" aria-label="运动限制查询参数">
          <option value="" title="全部参数">ALL</option>
          <option value="ACC" title="加速度">ACC</option>
          <option value="SPEED" title="速度">SPD</option>
          <option value="CURRENT" title="电流">CUR</option>
        </select>
      </div>
      <div class="motion-command-field motion-command-field--parameter-query">
        <button class="motion-command-button motion-command-button--accent" type="button" @click="queryParameter('#GETPID', pidQuery)">
          <span class="motion-command-code">#GETPID</span>
          <span class="motion-command-label">查询 PID</span>
        </button>
        <select v-model="pidQuery.node" class="motion-command-select" aria-label="PID 查询节点">
          <option value="all">ALL</option>
          <option v-for="node in nodes" :key="node" :value="String(node)">J{{ node }}</option>
        </select>
        <select v-model="pidQuery.parameter" class="motion-command-select" aria-label="PID 查询参数">
          <option value="">ALL</option>
          <option>KP</option>
          <option>KI</option>
          <option>KD</option>
          <option>KV</option>
        </select>
      </div>
    </section>

    <section class="motion-command-group motion-command-group--parameter-write" role="group" aria-label="节点参数写入">
      <form class="motion-command-field motion-command-field--parameter-set" @submit.prevent="setLimits">
        <button class="motion-command-button motion-command-button--limit" type="submit">
          <span class="motion-command-code">#SETLIMIT</span>
          <span class="motion-command-label">设置限制</span>
        </button>
        <select v-model="limitNode" class="motion-command-select" aria-label="运动限制写入节点">
          <option value="all">ALL</option>
          <option v-for="node in nodes" :key="node" :value="String(node)">J{{ node }}</option>
        </select>
        <label class="motion-command-parameter" title="加速度">
          <span>ACC</span>
          <input v-model.number="limitValues.acc" type="number" :min="1 / 51200" max="1000" step="any" aria-label="加速度限制">
        </label>
        <label class="motion-command-parameter" title="速度">
          <span>SPD</span>
          <input v-model.number="limitValues.speed" type="number" min="0" max="30" step="0.1" aria-label="速度限制">
        </label>
        <label class="motion-command-parameter" title="电流">
          <span>CUR</span>
          <input v-model.number="limitValues.current" type="number" min="0.001" max="3.3" step="0.001" aria-label="电流限制">
        </label>
      </form>
      <form class="motion-command-field motion-command-field--parameter-set" @submit.prevent="setPid">
        <button class="motion-command-button motion-command-button--pid" type="submit">
          <span class="motion-command-code">#SETPID</span>
          <span class="motion-command-label">设置 PID</span>
        </button>
        <select v-model="pidNode" class="motion-command-select" aria-label="PID 写入节点">
          <option value="all">ALL</option>
          <option v-for="node in nodes" :key="node" :value="String(node)">J{{ node }}</option>
        </select>
        <label v-for="key in ['kp', 'ki', 'kd', 'kv']" :key="key" class="motion-command-parameter">
          <span>{{ key.toUpperCase() }}</span>
          <input v-model.number="pidValues[key]" type="number" min="0" max="2147483647" step="1" :aria-label="key.toUpperCase()">
        </label>
      </form>
    </section>

    <section class="motion-command-group motion-command-group--lighting" role="group" aria-label="灯光和节点状态">
      <div class="motion-command-field motion-command-field--light-mode">
        <button class="motion-command-button motion-command-button--success" type="button" @click="run('!RGB_ON', '打开灯光')">
          <span class="motion-command-code">!RGB_ON</span>
          <span class="motion-command-label">打开灯光</span>
        </button>
        <button class="motion-command-button" type="button" @click="run('!RGB_OFF', '关闭灯光')">
          <span class="motion-command-code">!RGB_OFF</span>
          <span class="motion-command-label">关闭灯光</span>
        </button>
        <div class="motion-command-field motion-command-field--rgb-mode">
          <button class="motion-command-button motion-command-button--accent" type="button" @click="run('!RGB_MODE ' + rgbMode, '设置灯效模式')">
            <span class="motion-command-code">!RGB_MODE</span>
            <span class="motion-command-label">设置模式</span>
          </button>
          <select v-model.number="rgbMode" class="motion-command-select" aria-label="灯效模式">
            <option v-for="mode in rgbModes" :key="mode.value" :value="mode.value">
              {{ mode.value }}. {{ mode.label }}
            </option>
          </select>
        </div>
      </div>
      <form class="motion-command-field motion-command-field--custom-light" @submit.prevent="setRgb">
        <button class="motion-command-button motion-command-button--accent" type="submit">
          <span class="motion-command-code">!RGB_CUSTOM</span>
          <span class="motion-command-label">自定义颜色</span>
        </button>
        <label v-for="(key, index) in ['r', 'g', 'b']" :key="key" class="motion-command-parameter">
          <span>{{ ['R', 'G', 'B'][index] }}</span>
          <input v-model.number="rgb[key]" type="number" min="0" max="255" step="1" :aria-label="['红色', '绿色', '蓝色'][index]">
        </label>
      </form>
      <div class="motion-command-field motion-command-field--online">
        <button class="motion-command-button motion-command-button--success" type="button" @click="run(onlineNode === 'all' ? '#ONLINE' : '#ONLINE ' + onlineNode, '查询节点状态')">
          <span class="motion-command-code">#ONLINE</span>
          <span class="motion-command-label">查询节点</span>
        </button>
        <select v-model="onlineNode" class="motion-command-select" aria-label="在线查询节点">
          <option value="all">ALL</option>
          <option v-for="node in nodes" :key="node" :value="String(node)">J{{ node }}</option>
        </select>
      </div>
    </section>

    <section class="motion-command-group motion-command-group--arm" role="group" aria-label="机械臂启停与姿态">
      <button class="motion-command-button motion-command-button--success" type="button" @click="run('!START', '启动机械臂')"><span class="motion-command-code">!START</span><span class="motion-command-label">启动</span></button>
      <button class="motion-command-button motion-command-button--danger" type="button" @click="run('!CLOSE', '休息并失能')"><span class="motion-command-code">!CLOSE</span><span class="motion-command-label">休息</span></button>
      <button class="motion-command-button" type="button" @click="run('!HOME', '工作姿态')"><span class="motion-command-code">!HOME</span><span class="motion-command-label">工作姿态</span></button>
      <button class="motion-command-button" type="button" @click="run('!RESET', '回零姿态')"><span class="motion-command-code">!RESET</span><span class="motion-command-label">回零姿态</span></button>
      <button class="motion-command-button" type="button" @click="run('!HD_EN', '使能手爪')"><span class="motion-command-code">!HD_EN</span><span class="motion-command-label">手爪使能</span></button>
      <button class="motion-command-button" type="button" @click="run('!HD_DIS', '失能手爪')"><span class="motion-command-code">!HD_DIS</span><span class="motion-command-label">手爪失能</span></button>
    </section>
  </div>
</template>

<style src="./MotionCommandLayout.css"></style>
