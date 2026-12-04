<script src="./Workbench.js"></script>

<template>
  <div class="t3-shell" :data-edition="edition">
    <header class="topbar">
      <a class="brand" href="#" @click.prevent="page = 'settings'">
        <span class="brand-mark"><Icon name="motion" /></span>
        <span><b>T3<span class="brand-light"> STUDIO</span></b><small>机械臂工作台</small></span>
      </a>
      <nav class="navigation" aria-label="工作台页面">
        <button v-for="item in pages" :key="item.key" :class="{ active: page === item.key }" :aria-current="page === item.key ? 'page' : undefined" @click="page = item.key">
          <Icon :name="item.icon" />{{ item.name }}
        </button>
      </nav>
      <span class="edition-badge"><i></i>{{ edition === 'ros2' ? 'ROS 2 版' : '普通版' }}<small>v{{ version }}</small></span>
    </header>

    <div class="workspace">
      <section class="connection-bar" aria-label="连接与设备控制">
        <span class="connection-symbol"><Icon name="plug" /></span>
        <label class="inline-field"><span>设备端口</span><input v-model="connection.port" list="device-ports" :placeholder="edition === 'ros2' ? '/dev/ttyUSB0' : '选择或输入串口'" :disabled="state.status.connected || state.busy" aria-label="设备端口" /></label>
        <datalist id="device-ports"><option v-for="item in connection.ports" :key="item.device" :value="item.device">{{ item.description }}</option></datalist>
        <button class="icon-button" title="刷新串口" aria-label="刷新串口" :disabled="state.busy" @click="bench.scan"><Icon name="refresh" /></button>
        <label class="inline-field baud-field"><span>波特率</span><select v-model.number="connection.baudrate" :disabled="state.status.connected || state.busy" aria-label="波特率"><option :value="115200">115200</option><option :value="57600">57600</option><option :value="38400">38400</option></select></label>
        <button class="button primary connect-button" :disabled="state.busy || (!connection.port && !state.status.connected)" @click="bench.connect"><Icon name="plug" />{{ state.status.connected ? '断开连接' : '连接设备' }}</button>
        <span class="toolbar-separator"></span>
        <button class="button warning" :disabled="!state.status.connected" @click="bench.control('pause')"><Icon name="pause" />暂停</button>
        <button class="button subtle" :disabled="!state.status.connected" @click="bench.control('resume')"><Icon name="play" />恢复</button>
        <button class="button danger emergency" :disabled="!state.status.connected" @click="bench.control('stop')"><Icon name="stop" />急停</button>
      </section>

      <div class="workspace-body">
        <section class="control-area">
          <div class="page-heading">
            <div><span class="eyebrow">{{ edition === 'ros2' ? 'ROS 2 / DEVICE WORKSPACE' : 'LOCAL / DEVICE WORKSPACE' }}</span><h1>{{ current.name }}<span>{{ current.detail }}</span></h1></div>
            <div class="live-state"><span class="live-dot" :class="{ online: state.status.connected }"></span><span>{{ bench.robotName.value }}</span><span class="mode-tag" v-if="state.status.simulation">模拟设备</span></div>
          </div>
          <div v-if="state.error || state.notice" class="notice-bar" :class="{ error: state.error }" :role="state.error ? 'alert' : 'status'">
            <Icon :name="state.error ? 'close' : 'check'" /><span>{{ state.error || state.notice }}</span><button aria-label="关闭提示" @click="state.error = ''; state.notice = ''"><Icon name="close" /></button>
          </div>
          <main class="page-content"><KeepAlive><component :is="current.component" :bench="bench" /></KeepAlive></main>
        </section>

        <section class="terminal-panel" aria-label="设备终端">
          <div class="terminal-heading">
            <span class="terminal-label"><Icon name="terminal" />通信终端<span class="terminal-counter">{{ state.logs.length }}</span></span>
            <div class="terminal-filters"><button v-for="item in [{ key: 'all', label: '全部' }, { key: 'tx', label: '发送' }, { key: 'rx', label: '接收' }, { key: 'error', label: '异常' }]" :key="item.key" :class="{ active: filter === item.key }" @click="filter = item.key">{{ item.label }}</button></div>
            <div class="terminal-tools"><button @click="bench.exportLogs">导出日志</button><button @click="state.logs = []">清空显示</button></div>
          </div>
          <div ref="terminal" class="terminal-output" role="log" aria-live="off">
            <div v-for="(row, index) in lines" :key="index" class="log-line" :class="row.direction"><time>{{ row.at }}</time><b>{{ ({ tx: 'TX', rx: 'RX', error: 'ERR', system: 'SYS' })[row.direction] || 'SYS' }}</b><span>{{ row.text }}</span></div>
            <div v-if="!lines.length" class="log-empty">暂无匹配日志</div>
          </div>
          <form class="terminal-form" @submit.prevent="submit"><Icon name="terminal" /><input v-model="input" aria-label="终端命令" placeholder="输入设备命令，如 #STATUS；↑ ↓ 调取历史命令" spellcheck="false" @keydown.up.prevent="recall(-1)" @keydown.down.prevent="recall(1)" /><button :disabled="state.busy || !input.trim() || !state.status.connected" type="submit">发送<Icon name="arrow" /></button></form>
        </section>
      </div>
      <footer class="status-footer"><span><i :class="{ online: state.status.connected }"></i>{{ state.status.connected ? (state.status.simulation ? '模拟连接' : '设备已连接') : '等待设备连接' }}<span v-if="state.status.port"> · {{ state.status.port }}</span></span><span>{{ edition === 'ros2' ? 'ROS 2 服务 / 动作调度' : '本地串口 / 独立运行' }}<span class="footer-divider">|</span>{{ state.status.firmware ? '固件 ' + state.status.firmware : '七通道控制' }}<span class="footer-divider">|</span>日志实时记录</span></footer>
    </div>

    <div v-if="bench.dialog.value" class="dialog-backdrop" @keydown.esc="bench.finishConfirm(false)">
      <section class="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="confirmation-title">
        <span class="dialog-symbol"><Icon name="motion" /></span><h2 id="confirmation-title">{{ bench.dialog.value.title }}</h2><p>{{ bench.dialog.value.message }}</p>
        <label class="confirmation-check"><input v-model="bench.confirmed.value" type="checkbox" />我已核对现场条件，可以执行</label>
        <div class="dialog-actions"><button class="button" @click="bench.finishConfirm(false)">返回</button><button class="button primary" :disabled="!bench.confirmed.value" @click="bench.finishConfirm(true)">确认执行<Icon name="arrow" /></button></div>
      </section>
    </div>
  </div>
</template>

<style src="./Workbench.css"></style>
