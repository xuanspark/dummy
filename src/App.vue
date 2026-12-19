<script setup>
import { computed, reactive, ref } from 'vue'
import {
  DEFAULT_ACCELERATION_FORM,
  DEFAULT_PIDV_FORM,
  calculateAcceleration,
  calculatePidv,
  formatNumber,
} from './utils/calculations'

const accelerationForm = reactive({ ...DEFAULT_ACCELERATION_FORM })
const pidvForm = reactive({ ...DEFAULT_PIDV_FORM })
const copyNotice = ref('')
const accelerationNotice = ref('')
const pidvNotice = ref('')

const accelerationState = computed(() => calculateAcceleration(accelerationForm))
const pidvState = computed(() => calculatePidv(pidvForm))

function resetAcceleration() {
  Object.assign(accelerationForm, DEFAULT_ACCELERATION_FORM)
  accelerationNotice.value = '已恢复默认参数'
}

function resetPidv() {
  Object.assign(pidvForm, DEFAULT_PIDV_FORM)
  pidvNotice.value = '已恢复默认参数'
}

function recalculateAcceleration() {
  accelerationNotice.value = Object.keys(accelerationState.value.errors).length > 0
    ? '请先修正输入'
    : '已按当前输入更新结果'
}

function recalculatePidv() {
  pidvNotice.value = Object.keys(pidvState.value.errors).length > 0
    ? '请先修正输入'
    : '已按当前输入更新命令'
}

async function copyCommand(command) {
  if (!command) return
  try {
    await navigator.clipboard.writeText(command)
    copyNotice.value = '命令已复制'
  } catch {
    copyNotice.value = '当前浏览器不允许自动复制，请手动选择命令'
  }
  window.setTimeout(() => {
    copyNotice.value = ''
  }, 2400)
}

function errorFor(state, field) {
  return state.errors[field] || ''
}
</script>

<template>
  <main class="app-shell">
    <header class="page-header">
      <div>
        <p class="eyebrow">T3 机械臂工具</p>
        <h1>参数计算器</h1>
        <p class="page-summary">集中整理加速度与 PIDV 参数，生成可直接发送到节点的配置命令。</p>
      </div>
      <div class="header-badge">
        <span class="status-dot"></span>
        独立计算模式
      </div>
    </header>

    <section class="notice-panel">
      <strong>换算基准</strong>
      <span>1 圈 = 51200 子步。加速度输入单位为转/秒²，固件命令使用相同的转/秒²单位。</span>
    </section>

    <section class="calculator-grid">
      <article class="calculator-card">
        <div class="card-heading">
          <div>
            <p class="card-index">01</p>
            <h2>加速度计算</h2>
          </div>
          <span class="unit-chip">ACC</span>
        </div>
        <p class="card-description">输入目标加速度和速度，查看固件子步值、加速时间与加速距离。</p>

        <div class="form-grid">
          <label class="field">
            <span>节点编号</span>
            <input v-model.number="accelerationForm.node" type="number" min="1" max="7" step="1" />
            <small>范围 1～7</small>
            <em v-if="errorFor(accelerationState, 'node')">{{ errorFor(accelerationState, 'node') }}</em>
          </label>
          <label class="field">
            <span>加速度</span>
            <div class="input-with-unit">
              <input v-model.number="accelerationForm.acceleration" type="number" min="0.00001953" max="1000" step="any" />
              <b>转/秒²</b>
            </div>
            <small>范围 0.00001953～1000</small>
            <em v-if="errorFor(accelerationState, 'acceleration')">{{ errorFor(accelerationState, 'acceleration') }}</em>
          </label>
          <label class="field">
            <span>目标速度</span>
            <div class="input-with-unit">
              <input v-model.number="accelerationForm.targetSpeed" type="number" min="0" max="30" step="any" />
              <b>转/秒</b>
            </div>
            <small>范围 0～30</small>
            <em v-if="errorFor(accelerationState, 'targetSpeed')">{{ errorFor(accelerationState, 'targetSpeed') }}</em>
          </label>
        </div>

        <div v-if="accelerationState.result" class="result-panel">
          <div class="result-grid">
            <div class="result-item">
              <span>固件加速度</span>
              <strong>{{ formatNumber(accelerationState.result.accelerationSubsteps, 2) }}</strong>
              <small>子步/秒²</small>
            </div>
            <div class="result-item">
              <span>固件目标速度</span>
              <strong>{{ formatNumber(accelerationState.result.targetSpeedSubsteps, 2) }}</strong>
              <small>子步/秒</small>
            </div>
            <div class="result-item">
              <span>达到目标速度</span>
              <strong>{{ formatNumber(accelerationState.result.rampTime, 4) }}</strong>
              <small>秒</small>
            </div>
            <div class="result-item">
              <span>加速距离</span>
              <strong>{{ formatNumber(accelerationState.result.distance, 4) }}</strong>
              <small>圈</small>
            </div>
          </div>
          <div class="command-row">
            <code>{{ accelerationState.result.command }}</code>
            <button class="copy-button" type="button" @click="copyCommand(accelerationState.result.command)">复制</button>
          </div>
        </div>
        <div v-else class="error-summary">请修正输入后再查看计算结果。</div>

        <div class="card-actions">
          <button class="primary-button" type="button" @click="recalculateAcceleration">计算参数</button>
          <button class="text-button" type="button" @click="resetAcceleration">恢复默认</button>
          <span v-if="accelerationNotice" class="action-notice">{{ accelerationNotice }}</span>
        </div>
      </article>

      <article class="calculator-card">
        <div class="card-heading">
          <div>
            <p class="card-index">02</p>
            <h2>PIDV 参数</h2>
          </div>
          <span class="unit-chip accent">KP · KI · KD · KV</span>
        </div>
        <p class="card-description">整理位置、积分、微分和速度增益，校验范围并生成节点命令。</p>

        <div class="form-grid pidv-grid">
          <label class="field">
            <span>节点编号</span>
            <input v-model.number="pidvForm.node" type="number" min="1" max="7" step="1" />
            <small>范围 1～7</small>
            <em v-if="errorFor(pidvState, 'node')">{{ errorFor(pidvState, 'node') }}</em>
          </label>
          <label v-for="field in ['kp', 'ki', 'kd', 'kv']" :key="field" class="field">
            <span>{{ field.toUpperCase() }}</span>
            <input v-model.number="pidvForm[field]" type="number" min="0" max="5000" step="1" />
            <small>范围 0～5000</small>
            <em v-if="errorFor(pidvState, field)">{{ errorFor(pidvState, field) }}</em>
          </label>
        </div>

        <div v-if="pidvState.result" class="result-panel">
          <div class="gain-list">
            <div v-for="field in ['kp', 'ki', 'kd', 'kv']" :key="field" class="gain-row">
              <span>{{ field.toUpperCase() }}</span>
              <strong>{{ pidvState.result[field] }}</strong>
              <div class="gain-track"><i :style="{ width: `${pidvState.result[`${field}Percent`]}%` }"></i></div>
              <small>{{ formatNumber(pidvState.result[`${field}Percent`], 1) }}%</small>
            </div>
          </div>
          <div class="command-row">
            <code>{{ pidvState.result.command }}</code>
            <button class="copy-button" type="button" @click="copyCommand(pidvState.result.command)">复制</button>
          </div>
        </div>
        <div v-else class="error-summary">请修正输入后再查看参数命令。</div>

        <div class="card-actions">
          <button class="primary-button" type="button" @click="recalculatePidv">校验参数</button>
          <button class="text-button" type="button" @click="resetPidv">恢复默认</button>
          <span v-if="pidvNotice" class="action-notice">{{ pidvNotice }}</span>
        </div>
      </article>
    </section>

    <section class="formula-panel">
      <div>
        <p class="eyebrow">计算说明</p>
        <h2>参数与固件保持一致</h2>
      </div>
      <div class="formula-list">
        <p><code>子步/秒² = 转/秒² × 51200</code></p>
        <p><code>加速时间 = 目标速度 ÷ 加速度</code></p>
        <p><code>加速距离 = 0.5 × 加速度 × 加速时间²</code></p>
        <p>PIDV 命令按当前上位机安全策略校验为 0～5000 的整数，默认值采用当前电机板 DCE 配置。</p>
      </div>
    </section>

    <div v-if="copyNotice" class="copy-notice" role="status">{{ copyNotice }}</div>
  </main>
</template>
