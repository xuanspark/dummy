<script src="./Live.js"></script>
<template>
  <main class="live-view">
    <header>
      <strong>T3　实机跟随</strong>
      <span>只读</span>
      <a :href="back">返回离线测试板</a>
    </header>
    <RobotPreview v-if="actual" :bench="bench" />
    <div v-else class="waiting">等待六轴有效反馈，请确认普通版已连接机械臂</div>
    <aside>
      <small v-if="fresh && interval">采样间隔 {{ interval }} ms · {{ (1000 / interval).toFixed(1) }} Hz</small>
      <strong :class="{ stale: !fresh }">{{ fresh ? device.port + ' · 实机反馈' : actual ? '反馈中断 · 已冻结' : '等待设备' }}</strong>
      <small>{{ fresh ? (device.enabled ? '已使能' : '已失能') + ' · ' + device.state : '当前没有有效读数' }}</small>
      <div v-for="(value, i) in actual" :key="i" class="reading">
        <b>J{{ i + 1 }}</b>
        <span v-if="value != null">{{ value.toFixed(2) }}{{ i === 6 ? '%' : '°' }}</span>
        <span v-else class="stale">{{ device.hand_online ? '开度未知' : '离线' }}</span>
      </div>
      <small v-if="actual && !fresh">显示最后一次有效读数</small>
    </aside>
  </main>
</template>
<style scoped src="./Live.css"></style>
