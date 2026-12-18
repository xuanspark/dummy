<script setup>
defineProps({ interval: Number, fresh: Boolean, received: Boolean })
</script>
<template>
  <span class="live-view" :class="{ stale: !fresh }">
    <b>实机跟随 · 只读</b>
    <span v-if="interval">采样间隔 {{ interval }} ms · {{ (1000 / interval).toFixed(1) }} Hz</span>
    <span v-else>{{ fresh ? '采样中' : received ? '反馈中断 · 画面冻结' : '等待设备反馈' }}</span>
  </span>
</template>
<style scoped src="./Live.css"></style>
