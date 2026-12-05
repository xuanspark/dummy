<script src="./DeviceDiagnostics.js"></script>

<template>
  <section class="device-diagnostics" aria-label="设备诊断">
    <div class="diagnostic-overview">
      <span class="diagnostic-label"><Icon name="point" />七节点状态</span>
      <div class="node-indicators" aria-label="节点在线状态">
        <span v-for="node in nodes" :key="node.id" class="node-indicator" :class="node.state" :title="node.title">
          <i></i>J{{ node.id }}<small>{{ node.label }}</small>
        </span>
      </div>
      <span class="feedback-age" :title="`状态反馈年龄：${age}`">{{ age }}</span>
      <button class="diagnostic-export" :disabled="!bench.state.faultSnapshot" @click="bench.exportFault">
        导出故障快照
      </button>
    </div>
    <div v-if="fault" class="diagnostic-alarm" role="alert">
      <Icon name="close" />
      <div><b>{{ fault.title }}</b><span>{{ fault.detail }}</span></div>
      <small v-if="status.fault_detail?.age_ms">故障反馈年龄 {{ status.fault_detail.age_ms }} ms</small>
    </div>
    <div v-if="operation?.state === 'waiting'" class="diagnostic-operation" role="status">
      <Icon name="clock" />
      <span>等待设备终态 <code>{{ operation.command }}</code></span>
      <b>{{ Number(operation.elapsed_s || 0).toFixed(1) }} 秒</b>
      <small>以设备反馈为准</small>
    </div>
  </section>
</template>

<style scoped src="./DeviceDiagnostics.css"></style>
