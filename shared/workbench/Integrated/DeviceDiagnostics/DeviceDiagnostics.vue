<script src="./DeviceDiagnostics.js"></script>

<template>
  <section class="device-diagnostics" aria-label="设备诊断">
    <div
      v-if="bench.state.error || bench.state.notice"
      class="feedback-toast"
      :class="{ error: bench.state.error }"
      :role="bench.state.error ? 'alert' : 'status'"
    >
      <Icon :name="bench.state.error ? 'close' : 'info'" />
      <span tabindex="0" aria-label="提示详情">{{ bench.state.error || bench.state.notice }}</span>
      <button
        type="button"
        aria-label="关闭提示"
        @click="bench.state.error = ''; bench.state.notice = ''"
      >×</button>
    </div>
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
    <div v-if="fault && fault.key !== 'stale'" class="diagnostic-alarm" role="alert">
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
    <div v-if="bench.controls.value.pending || bench.controls.value.paused" class="diagnostic-operation" role="status">
      <Icon name="clock" />
      <b>{{ bench.robotName.value }}</b>
      <span>{{ bench.controls.value.pending ? '等待设备确认已暂停，暂不可继续运行' : '继续运行需单独确认，当前不是急停状态' }}</span>
    </div>
  </section>
</template>

<style scoped src="./DeviceDiagnostics.css"></style>
