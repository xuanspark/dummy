<script src="./MotionControl.js"></script>

<template>
  <div class="motion-layout">
    <section class="motion-command-line" aria-label="设备操作">
      <button v-for="item in commands" :key="item.command" class="quick" :class="'tone-' + item.tone"
              :disabled="!bench.ready.value" @click="bench.command(item.command)">
        <b>{{ item.title }}</b><span>{{ item.name }}</span>
      </button>
      <div class="command-field mode-field">
        <button class="segment-label" :disabled="!bench.ready.value" @click="bench.command('#CMDMODE ' + commandMode)">
          <b>CMDMODE</b><span>命令模式</span>
        </button>
        <select v-model.number="commandMode" aria-label="命令模式">
          <option :value="1">1 · 顺序点位</option>
          <option :value="2">2 · 可中断点位</option>
          <option :value="3">3 · 连续轨迹</option>
          <option :value="4">4 · 电机调参</option>
        </select>
      </div>
    </section>
    <section class="hand-control-line" aria-label="手爪控制">
      <button class="quick tone-teal" :disabled="!bench.ready.value" title="张开手爪并建立本次连接的开度参考"
              @click="bench.command('!HD_O')"><b>HD O</b><span>张开手爪</span></button>
      <button class="quick tone-blue" :disabled="!bench.ready.value" @click="bench.command('!HD_C')">
        <b>HD C</b><span>闭合手爪</span>
      </button>
    </section>
    <section class="joints-panel" aria-label="关节运动控制">
      <div class="joint-column-heading"><span>关节 / {{ bench.state.status.simulation === false ? '实测值' : '模拟值' }}</span><span>关节角度 / 手爪开度</span></div>
      <div class="joint-rows">
        <div v-for="(bounds, axis) in jointLimits" :key="axis" class="joint-row">
          <div class="joint-name">
            <b>J{{ axis + 1 }}</b><small>{{ format(bench.state.status.joints_deg?.[axis]) }}°</small>
          </div>
          <div class="joint-slider">
            <span>{{ bounds[0] }}°</span>
            <input type="range" :value="bench.state.status.joints_deg?.[axis]" :disabled="!canSlide"
                   :min="bounds[0]" :max="bounds[1]" step="0.1" :aria-label="'J' + (axis + 1) + ' 目标滑条'"
                   @input="slide(axis, $event)" />
            <span>{{ bounds[1] }}°</span>
          </div>
        </div>
        <div class="joint-row" title="手爪开度">
          <div class="joint-name">
            <b>J7</b><small>{{ format(bench.state.status.hand_percent) }}%</small>
          </div>
          <div class="joint-slider">
            <span>{{ handLimits[0] }}%</span>
            <input type="range" :min="handLimits[0]" :max="handLimits[1]" step="1" aria-label="J7 手爪开度滑条"
                   :value="bench.state.status.hand_percent" :disabled="!canSlideHand" @input="slideHand" />
            <span>{{ handLimits[1] }}%</span>
          </div>
        </div>
      </div>
      <div class="joint-footer">
        <label v-if="bench.state.status.simulation === false">实机只读</label>
        <label v-else>点位速度<input v-model.number="target.speed" :disabled="bench.state.status.active"
               type="number" min="0.1" max="100" step="0.1" aria-label="点位速度" @change="changeSpeed" /></label>
        <span>{{ execution }}</span>
      </div>
    </section>
  </div>
</template>

<style scoped src="../../../../test/cs/source/Integrated/MotionControl/MotionControl.css"></style>
<style scoped src="../../../../test/cs/pages/MotionControl/page.css"></style>
