<script src="./BoardDiagnostics.js"></script>

<template>
  <section class="device-diagnostics" aria-label="设备诊断">
    <div class="diagnostic-overview">
      <span class="diagnostic-label"><Icon name="point" />七节点状态</span>
      <div class="node-indicators" aria-label="节点在线状态">
        <span v-for="node in nodes" :key="node.id" class="node-indicator"
              :class="node.state" :title="node.title">
          <i></i>J{{ node.id }}<small>{{ node.label }}</small>
        </span>
      </div>
      <button v-if="hidden.length" class="reopen" type="button" @click="reopen">
        查看提示（{{ hidden.length }}）
      </button>
    </div>
    <div class="popup-stack">
      <div v-for="item in messages" v-show="!hidden.includes(item.key)" :key="item.key"
           class="feedback-toast" :class="{ error: item.error }"
           :role="item.error ? 'alert' : 'status'">
        <Icon name="info" />
        <span tabindex="0" aria-label="提示详情">
          <b>{{ item.title }}</b>
          {{ item.detail }}
        </span>
        <button type="button" aria-label="关闭提示" @click="dismiss(item.key)">×</button>
      </div>
    </div>
  </section>
</template>

<style scoped src="../../../cs/source/Integrated/DeviceDiagnostics/DeviceDiagnostics.css"></style>
<style scoped src="./BoardDiagnostics.css"></style>
