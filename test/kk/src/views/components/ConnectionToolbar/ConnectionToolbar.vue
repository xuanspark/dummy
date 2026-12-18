<script src="./ConnectionToolbar.js"></script>

<template>
  <div class="connection-toolbar" role="group" aria-label="设备连接与控制预览">
    <div class="toolbar-port-group">
      <span class="toolbar-field-label">端口</span>
      <span class="toolbar-port-status">未识别</span>
      <button
        type="button"
        class="toolbar-refresh-button"
        :class="{ 'is-refreshing': isRefreshing }"
        aria-label="刷新端口"
        title="刷新端口"
        @click="refreshPorts"
      >
        <span class="toolbar-button-code">REFRESH</span>
        <span>刷新</span>
      </button>
    </div>

    <label class="toolbar-baud-group">
      <span class="toolbar-field-label">波特率</span>
      <select id="toolbar-baud-rate" name="baudRate" v-model.number="baudRate" aria-label="波特率">
        <option :value="9600">9600</option>
        <option :value="19200">19200</option>
        <option :value="38400">38400</option>
        <option :value="57600">57600</option>
        <option :value="115200">115200</option>
      </select>
    </label>

    <div class="toolbar-actions" aria-label="设备操作">
      <button
        type="button"
        class="toolbar-button toolbar-button--connect"
        :class="{ 'is-connected': isConnected }"
        :aria-pressed="isConnected"
        @click="toggleConnection"
      >
        <span class="toolbar-button-code">{{ isConnected ? 'DISCONNECT' : 'CONNECT' }}</span>
        <span>{{ isConnected ? '断开连接' : '连接设备' }}</span>
      </button>
      <button
        type="button"
        class="toolbar-button toolbar-button--stop"
        @click="setArmStatus('急停')"
      >
        <span class="toolbar-button-code">!STOP</span>
        <span>软件急停</span>
      </button>
      <button
        type="button"
        class="toolbar-button toolbar-button--pause"
        @click="setArmStatus('暂停')"
      >
        <span class="toolbar-button-code">!PAUSE</span>
        <span>暂停</span>
      </button>
      <button
        type="button"
        class="toolbar-button toolbar-button--resume"
        @click="setArmStatus('工作')"
      >
        <span class="toolbar-button-code">!RESUME</span>
        <span>继续运行</span>
      </button>
    </div>

    <div class="toolbar-status-group" role="group" aria-label="连接状态与机械臂状态">
      <div class="toolbar-status-card">
        <span class="toolbar-status-label">连接状态</span>
        <span class="toolbar-status-value" :class="{ 'is-connected': isConnected }">
          {{ isConnected ? '已连接' : '未连接' }}
        </span>
      </div>
      <div class="toolbar-status-card">
        <span class="toolbar-status-label">机械臂状态</span>
        <span
          class="toolbar-status-value"
          :class="{
            'is-arm-enabled': armStatus === '使能' || armStatus === '工作',
            'is-arm-disabled': armStatus === '失能',
            'is-arm-paused': armStatus === '暂停',
            'is-arm-stopped': armStatus === '急停',
          }"
        >
          {{ armStatus }}
        </span>
      </div>
    </div>

    <span class="toolbar-sr-only" aria-live="polite">{{ refreshAnnouncement }}</span>
  </div>
</template>

<style src="./ConnectionToolbar.css"></style>
