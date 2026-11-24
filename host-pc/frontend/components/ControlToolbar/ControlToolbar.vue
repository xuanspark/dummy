<script src="./ControlToolbar.js"></script>

<template>
  <section class="control-toolbar" aria-label="设备控制栏">
    <label class="toolbar-cell">
      <span>端口</span>
      <input :value="endpoint" aria-label="设备端口" @input="$emit('update:endpoint', $event.target.value)">
    </label>
    <label class="toolbar-cell">
      <span>波特率</span>
      <select :value="baudRate" aria-label="串口波特率" @change="$emit('update:baud-rate', $event.target.value)">
        <option value="115200">115200</option>
        <option value="57600">57600</option>
        <option value="38400">38400</option>
      </select>
    </label>
    <div class="toolbar-cell toolbar-action">
      <span>连接</span>
      <button type="button" @click="send('#CONNECT')">{{ status.connected ? '检查连接' : '连接' }}</button>
    </div>
    <div class="toolbar-cell toolbar-action">
      <span>急停</span>
      <button type="button" class="danger" @click="send('!STOP')">急停</button>
    </div>
    <div class="toolbar-cell toolbar-action">
      <span>暂停</span>
      <button type="button" class="warning" @click="send('!PAUSE')">暂停</button>
    </div>
    <div class="toolbar-cell toolbar-action">
      <span>恢复</span>
      <button type="button" class="success" @click="send('!RESUME')">恢复</button>
    </div>
    <div class="toolbar-cell status-cell">
      <span>连接状态</span>
      <strong :class="status.connected ? 'status-online' : 'status-offline'">{{ status.connected ? (status.simulation ? '模拟已连接' : '已连接') : '未连接' }}</strong>
    </div>
    <div class="toolbar-cell status-cell">
      <span>机械臂状态</span>
      <strong>{{ !status.connected ? '未知' : status.teaching ? '示教中' : status.active_task_id ? '任务执行中' : '待机' }}</strong>
    </div>
  </section>
</template>

<style scoped src="./ControlToolbar.css"></style>
