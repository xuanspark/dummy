<script src="./Integrated.js"></script>

<template>
  <div class="integrated-host">
    <div class="integrated-shell" :data-page="page">
      <div class="system-strip">
        <span><Icon name="grid" />{{ current.name }}</span>
        <span :data-status-channel="state.statusChannel">{{ bench.statusChannelLabel.value }}</span>
        <span>{{ edition === 'ros2' ? 'ROS 2 版' : '普通版' }} · v{{ version }}</span>
      </div>
      <header class="app-header">
        <a class="brand" href="#settings" @click.prevent="page = 'settings'"><span class="brand-mark"><Icon name="motion" /></span><b>T3</b><span>机械臂控制台</span></a>
        <nav aria-label="工作台页面"><button v-for="item in pages" :key="item.key" :class="{ active: page === item.key }" :aria-current="page === item.key ? 'page' : undefined" @click="page = item.key"><Icon :name="item.icon" />{{ item.name }}</button></nav>
        <span class="edition-chip">{{ state.status.simulation ? '软件模拟' : state.status.connected ? '设备实机' : '等待连接' }}</span>
      </header>

      <section class="connection-bar" aria-label="连接与快捷控制">
        <div class="command-field port-field">
          <label class="segment-label" for="integrated-port"><b>PORT</b><span>端口</span></label>
          <input
            id="integrated-port"
            v-model="connection.port"
            list="integrated-ports"
            aria-label="设备端口"
            :title="connection.port || (connection.scanned ? '未识别串口，可刷新或手动输入端口' : '选择或输入设备端口')"
            :placeholder="connection.scanned && !connection.ports.length ? '未识别' : edition === 'ros2' ? '/dev/ttyUSB0' : '选择串口'"
            :disabled="!bench.connectionControls.value.canEdit"
          />
          <datalist id="integrated-ports">
            <option v-for="item in connection.ports" :key="item.device" :value="item.device">{{ item.description }}</option>
          </datalist>
          <button
            class="connection-refresh"
            type="button"
            title="重新扫描可用串口"
            aria-label="刷新串口"
            :aria-busy="connection.scanning"
            :disabled="!bench.connectionControls.value.canScan"
            @click="bench.scan"
          >
            <Icon name="refresh" />
            <span>{{ connection.scanning ? '刷新中' : '刷新' }}</span>
          </button>
        </div>
        <label class="command-field baud-field">
          <span class="segment-label"><b>BAUD</b><span>波特率</span></span>
          <select v-model.number="connection.baudrate" aria-label="波特率" :disabled="!bench.connectionControls.value.canEdit">
            <option :value="115200">115200</option>
            <option :value="57600">57600</option>
            <option :value="38400">38400</option>
          </select>
        </label>
        <button
          class="button connect-button"
          :class="{ 'is-connected': bench.connectionControls.value.attached }"
          :aria-busy="Boolean(connection.phase)"
          :disabled="!bench.connectionControls.value.canToggle"
          @click="bench.connect"
        >
          <Icon name="plug" />
          {{ bench.connectionControls.value.label }}
        </button>
        <button class="quick tone-red" :disabled="!bench.controls.value.canStop" @click="bench.control('stop')">
          <b>E-STOP</b><span>{{ state.status.simulation ? '停止模拟' : '软件急停' }}</span>
        </button>
        <button class="quick tone-orange" :disabled="!bench.controls.value.canPause || bench.controlBusy.value" @click="bench.control('pause')">
          <b>PAUSE</b><span>暂停</span>
        </button>
        <button class="quick tone-teal" :disabled="!bench.controls.value.canResume || bench.controlBusy.value" :title="bench.controls.value.resumeTitle" @click="bench.control('resume')">
          <b>RESUME</b><span>{{ bench.controls.value.resumeLabel }}</span>
        </button>
        <div class="connection-status"><span>连接状态</span><b><i :class="{ online: state.status.connected }"></i>{{ state.status.connected ? '已连接' : '未连接' }}</b></div>
        <div class="robot-status"><span>机械臂状态</span><b :title="bench.robotName.value"><i :class="{ online: state.status.enabled }"></i>{{ bench.robotName.value }}</b></div>
      </section>

      <DeviceDiagnostics :bench="bench" />

      <div class="workspace-body">
        <main class="page-content"><KeepAlive><component :is="current.component" :bench="bench" /></KeepAlive></main>
        <section class="terminal-panel" aria-label="设备终端">
          <div class="terminal-heading"><span><Icon name="terminal" />终端 · 信息显示<small>按收发时间排序 · 自动轮询不显示</small></span><div><button :class="{ active: filter === 'all' }" @click="filter = 'all'">全部</button><button :class="{ active: filter === 'error' }" @click="filter = 'error'">异常</button><button @click="bench.exportLogs">导出</button><button @click="bench.clearLogs">清空</button></div></div>
          <div ref="terminal" class="terminal-output" role="log" aria-live="off"><div v-for="row in lines" :key="row.id" class="log-line" :class="row.direction"><time>{{ row.at }}</time><b>{{ ({ tx: '发送', rx: '接收', error: '异常', system: '系统' })[row.direction] || '系统' }}</b><span>{{ row.text }}</span></div><div v-if="!lines.length" class="log-empty">暂无匹配信息</div></div>
          <form class="terminal-form" @submit.prevent="submit"><span>›</span><input v-model="input" aria-label="终端命令" placeholder="输入命令，例如 #STATUS；↑ ↓ 调取历史" spellcheck="false" @keydown.up.prevent="recall(-1)" @keydown.down.prevent="recall(1)" /><button class="button" :disabled="state.busy || !input.trim() || !state.status.connected">发送<Icon name="arrow" /></button></form>
        </section>
      </div>
      <div v-if="state.error || state.notice" class="feedback-toast" :class="{ error: state.error }" :role="state.error ? 'alert' : 'status'"><Icon :name="state.error ? 'close' : 'check'" /><span>{{ state.error || state.notice }}</span><button aria-label="关闭提示" @click="state.error = ''; state.notice = ''">×</button></div>
    </div>
    <div v-if="bench.dialog.value" class="dialog-backdrop" @keydown.esc="bench.finishConfirm(false)"><section class="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="confirmation-title"><h2 id="confirmation-title">{{ bench.dialog.value.title }}</h2><p>{{ bench.dialog.value.message }}</p><label class="confirmation-check"><input v-model="bench.confirmed.value" type="checkbox" />我已核对现场条件，可以执行</label><div class="dialog-actions"><button class="button" @click="bench.finishConfirm(false)">返回</button><button class="button primary" :disabled="!bench.confirmed.value" @click="bench.finishConfirm(true)">确认执行</button></div></section></div>
  </div>
</template>

<style src="./Integrated.css"></style>
