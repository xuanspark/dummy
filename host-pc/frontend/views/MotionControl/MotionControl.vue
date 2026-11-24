<script src="./MotionControl.js"></script>

<template>
  <section aria-label="运动控制面板">
    <div class="motion-commands">
      <button v-for="item in commands" :key="item.command" class="matrix-command" :disabled="state.busy" @click="executeCommand(item.command)">
        <span>{{ item.label }}</span>
        <code>{{ item.command }}</code>
      </button>
      <button class="matrix-command" @click="executeCommand(`#CMDMODE ${commandMode}`)"><span>设置命令模式</span><code>#CMDMODE</code></button>
      <label class="matrix-cell">模式
        <select v-model="commandMode" aria-label="命令模式">
          <option :value="1">1 · 顺序点位</option>
          <option :value="2">2 · 可中断点位</option>
          <option :value="3">3 · 连续轨迹</option>
          <option :value="4">4 · 电机调参</option>
        </select>
      </label>
      <button class="matrix-command" @click="executeCommand('!HD_O')"><span>张开手爪</span><code>!HD_O</code></button>
      <button class="matrix-command" @click="executeCommand('!HD_C')"><span>闭合手爪</span><code>!HD_C</code></button>
      <div class="motion-options matrix-cell">
        <label>运动速度<input v-model.number="target.speed" type="number" min="0.1" max="100" step="0.1" aria-label="运动速度"></label>
        <button class="command-button" :disabled="!state.status.connected" @click="readCurrent">读取当前位置</button>
        <button class="command-button primary" :disabled="!canMove" @click="move()">执行全部关节</button>
      </div>
      <button class="matrix-command" @click="setHand"><span>设置手爪开度</span><code>!HD_POS</code></button>
      <label class="matrix-cell">开度（%）<input v-model.number="handPercent" type="number" min="0" max="100" step="1" aria-label="手爪开度"></label>
    </div>
    <div class="joint-table">
      <form v-for="(limit, index) in jointLimits" :key="index" class="joint-row" @submit.prevent="move(index)">
        <div class="joint-name">
          <strong>J{{ index + 1 }}</strong>
          <span>{{ state.status.connected ? Number(state.status.joints_deg?.[index] ?? 0).toFixed(2) + '°' : '未连接' }}</span>
        </div>
        <div class="joint-slider">
          <span>{{ limit[0] }}°</span>
          <input v-model.number="target.joints_deg[index]" :aria-label="`J${index + 1} 角度滑条`" type="range" :min="limit[0]" :max="limit[1]" step="0.1">
          <span>{{ limit[1] }}°</span>
        </div>
        <label class="joint-value">
          <input v-model.number="target.joints_deg[index]" :aria-label="`J${index + 1} 目标角度`" type="number" :min="limit[0]" :max="limit[1]" step="0.1" required>
          <span>°</span>
        </label>
        <div class="joint-execute"><button class="command-button" type="submit" :disabled="!canMove">执行 J{{ index + 1 }}</button></div>
      </form>
    </div>
    <div class="motion-feedback">
      <span>任务：{{ state.task ? stateNames[state.task.state] : '等待操作' }}</span>
      <span>{{ state.task?.progress?.message || '拖动滑条设置目标角度，点击执行提交模拟运动。' }}</span>
    </div>
  </section>
</template>

<style scoped src="./MotionControl.css"></style>
