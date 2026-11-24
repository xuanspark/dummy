<script src="./BasicSettings.js"></script>

<template>
  <section class="settings-grid">
    <article class="card">
      <div class="card-heading"><h3>设备状态</h3><span class="badge">当前会话</span></div>
      <dl class="status-list">
        <div><dt>连接状态</dt><dd>{{ state.status.connected ? '已连接' : '未连接' }}</dd></div>
        <div><dt>控制状态</dt><dd>{{ state.status.enabled ? '已使能' : '未使能' }}</dd></div>
        <div><dt>示教状态</dt><dd>{{ state.status.teaching ? '拖动示教中' : '未进入' }}</dd></div>
        <div><dt>准备状态</dt><dd>{{ state.status.homed ? '已就绪' : '待核对' }}</dd></div>
        <div><dt>设备类型</dt><dd>{{ state.status.simulation ? '软件模拟设备' : '等待设备信息' }}</dd></div>
      </dl>
      <p class="hint">普通版使用本地运行器验证页面、任务和示教流程，设备驱动可在运行层替换。</p>
    </article>
    <article class="card">
      <div class="card-heading"><h3>示教偏好</h3><button class="secondary" @click="load">重新读取</button></div>
      <form @submit.prevent="save">
        <label>编辑限速<input v-model.number="settings.edit_speed_limit" type="number" min="0.1" max="100" step="0.1" required></label>
        <label>采样间隔（毫秒）<input v-model.number="settings.record_interval_ms" type="number" min="50" max="10000" step="1" required></label>
        <label>静止阈值（度）<input v-model.number="settings.still_threshold_deg" type="number" min="0.01" max="10" step="0.01" required></label>
        <p class="hint">采样间隔和静止阈值先持久化保存，连续录制功能尚未开放。运动控制使用编辑限速。</p>
        <button type="submit" :disabled="state.busy">保存设置</button>
      </form>
    </article>
    <article class="card wide">
      <div class="card-heading"><h3>六轴软件限位</h3><span class="muted">角度单位：度</span></div>
      <div class="limit-grid">
        <div v-for="(limit, index) in limits" :key="index" class="limit-item">
          <strong>J{{ index + 1 }}</strong><span>{{ limit[0] }}° ～ {{ limit[1] }}°</span>
        </div>
      </div>
      <p class="hint">超限点位会在保存和执行前被拒绝，限位来自软件配置。</p>
    </article>
  </section>
</template>

<style scoped src="./BasicSettings.css"></style>
