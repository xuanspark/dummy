<script src="./BasicSettings.js"></script>

<template>
  <div class="basic-layout">
    <section class="query-line" aria-label="状态查询"><button v-for="item in queries" :key="item.command" class="quick" :class="`tone-${item.tone}`" :disabled="!bench.ready.value" @click="send(item.command)"><b>{{ item.title }}</b><span>{{ item.name }}</span></button></section>

    <section class="maintenance-line" aria-label="零点标定与设备维护">
      <button class="quick tone-green" :disabled="!bench.ready.value" @click="send('!CALIBRATION')"><b>CALIB</b><span>零点标定</span></button>
      <div class="command-field offset-field"><button class="segment-label tone-purple" :disabled="!bench.ready.value" @click="send(`#OFFSET_J ${offsetNode}`)"><b>OFFSET</b><span>设置零点偏移</span></button><select v-model="offsetNode" aria-label="偏移节点"><option value="all">ALL</option><option v-for="n in 7" :key="n" :value="n">J{{ n }}</option></select></div>
      <button class="quick tone-blue" :disabled="!bench.ready.value" @click="send('!HD_ZERO')"><b>HD ZERO</b><span>手爪标定</span></button>
      <form class="command-field current-field" @submit.prevent="send(`!HD_I ${current}`)"><button class="segment-label tone-teal" :disabled="!bench.ready.value"><b>HD_I</b><span>设置手爪电流</span></button><input v-model.number="current" type="number" min="0.01" max="2" step="0.01" aria-label="手爪电流" required /><span class="field-unit">A</span></form>
      <div class="command-field reboot-field"><button class="segment-label tone-orange" :disabled="!bench.ready.value" @click="send(rebootNode === 'all' ? '#REBOOT' : `#REBOOT ${rebootNode}`)"><b>REBOOT</b><span>重启设备</span></button><select v-model="rebootNode" aria-label="重启节点"><option value="all">ALL</option><option value="0">REF</option><option v-for="n in 7" :key="n" :value="n">J{{ n }}</option></select></div>
      <span class="line-separator"></span>
      <div class="command-field parameter-query"><button class="segment-label tone-blue" :disabled="!bench.ready.value" @click="queryParameters('#GETLIMIT', limitQuery)"><b>GETLIMIT</b><span>查询运动限制</span></button><select v-model="limitQuery.node" aria-label="运动限制查询节点"><option value="all">ALL</option><option v-for="n in 7" :key="n" :value="n">J{{ n }}</option></select><select v-model="limitQuery.parameter" aria-label="运动限制查询参数"><option value="">ALL</option><option>ACC</option><option>SPEED</option><option>CURRENT</option></select></div>
      <div class="command-field parameter-query pid-query"><button class="segment-label tone-purple" :disabled="!bench.ready.value" @click="queryParameters('#GETPID', pidQuery)"><b>GETPID</b><span>查询控制参数</span></button><select v-model="pidQuery.node" aria-label="控制参数查询节点"><option value="all">ALL</option><option v-for="n in 7" :key="n" :value="n">J{{ n }}</option></select><select v-model="pidQuery.parameter" aria-label="控制参数查询参数"><option value="">ALL</option><option>KP</option><option>KI</option><option>KD</option><option>KV</option></select></div>
    </section>

    <section class="parameter-write-line" aria-label="节点参数写入">
      <form class="command-field parameter-set limit-set" @submit.prevent="writeLimit"><button class="segment-label tone-blue" :disabled="!bench.ready.value"><b>SETLIMIT</b><span>设置运动限制</span></button><select v-model="limit.node" aria-label="运动限制写入节点"><option value="all">ALL</option><option v-for="n in 7" :key="n" :value="n">J{{ n }}</option></select><label><span>ACC</span><input v-model.number="limit.acc" type="number" :min="1 / 51200" max="1000" step="any" aria-label="加速度限制" required /></label><label><span>SPEED</span><input v-model.number="limit.speed" type="number" min="0" max="30" step="0.1" aria-label="速度限制" required /></label><label><span>CURRENT</span><input v-model.number="limit.current" type="number" min="0.001" max="3.3" step="0.001" aria-label="电流限制" required /></label></form>
      <form class="command-field parameter-set pid-set" @submit.prevent="writePid"><button class="segment-label tone-purple" :disabled="!bench.ready.value"><b>SETPID</b><span>设置控制参数</span></button><select v-model="pid.node" aria-label="PID 写入节点"><option value="all">ALL</option><option v-for="n in 7" :key="n" :value="n">J{{ n }}</option></select><label v-for="key in ['kp', 'ki', 'kd', 'kv']" :key="key"><span>{{ key.toUpperCase() }}</span><input v-model.number="pid[key]" type="number" min="0" max="2147483647" step="1" :aria-label="key.toUpperCase()" required /></label></form>
    </section>

    <section class="lighting-line" aria-label="灯光和节点状态">
      <div class="command-field light-mode-field"><button class="segment-label tone-teal" :disabled="!bench.ready.value" @click="send('!RGB_ON')"><b>RGB ON</b><span>打开灯光</span></button><button class="segment-label tone-gray" :disabled="!bench.ready.value" @click="send('!RGB_OFF')"><b>RGB OFF</b><span>关闭灯光</span></button><button class="segment-label tone-purple" :disabled="!bench.ready.value" @click="send(`!RGB_MODE ${light.mode}`)"><b>MODE</b><span>设置灯效模式</span></button><select v-model.number="light.mode" aria-label="灯效模式"><option v-for="(name, index) in modes" :key="index" :value="index">{{ index }} {{ name }}</option></select></div>
      <form class="command-field custom-light-field" @submit.prevent="send(`!RGB_CUSTOM ${light.red} ${light.green} ${light.blue}`)"><button class="segment-label tone-blue" :disabled="!bench.ready.value"><b>RGB</b><span>自定义颜色</span></button><label v-for="(key, index) in ['red', 'green', 'blue']" :key="key"><span :class="key">{{ ['R', 'G', 'B'][index] }}</span><input v-model.number="light[key]" type="number" min="0" max="255" step="1" :aria-label="`灯光 ${key}`" required /></label><i class="color-swatch" :style="{ background: `rgb(${light.red},${light.green},${light.blue})` }"></i></form>
      <div class="command-field online-field"><button class="segment-label tone-teal" :disabled="!bench.ready.value" @click="send(`#ONLINE ${onlineNode}`)"><b>ONLINE</b><span>查询节点状态</span></button><select v-model="onlineNode" aria-label="在线查询节点"><option value="all">ALL</option><option v-for="n in 7" :key="n" :value="n">J{{ n }}</option></select></div>
    </section>
  </div>
</template>

<style scoped src="./BasicSettings.css"></style>
