<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { JOINT_OPTIONS, getJointProfile } from './utils/hardwareProfiles'
import { calculateAcceleration, calculatePidv, formatNumber } from './utils/calculations'
import {
  MOTION_STATE_OPTIONS,
  SEVERITY_OPTIONS,
  SYMPTOM_OPTIONS,
  buildTuningRecommendation,
  getParameterMeta,
  validateTuningForm,
} from './utils/tuningAdvisor'

const STORAGE_KEY = 't3-parameter-calculator-tuning-plan'

const selectedJoint = ref('J1')
const symptom = ref('jitter')
const severity = ref('moderate')
const motionState = ref('stationary')
const analysisResult = ref(null)
const previousSnapshot = ref(null)
const notice = ref('')
const savedAt = ref('')

const tuningForm = reactive({
  reducerRatio: 50,
  acceleration: 100,
  speed: 30,
  currentLimit: 2,
  kp: 200,
  ki: 300,
  kd: 250,
  kv: 80,
})

const profile = computed(() => getJointProfile(selectedJoint.value))
const currentErrors = computed(() => validateTuningForm(tuningForm, profile.value))
const profileForAnalysis = computed(() => ({
  ...profile.value,
  ratio: Number(tuningForm.reducerRatio),
}))
const jointNumber = computed(() => Number(selectedJoint.value.replace('J', '')))
const accelerationState = computed(() => calculateAcceleration({
  node: jointNumber.value,
  acceleration: Number(tuningForm.acceleration),
  targetSpeed: Number(tuningForm.speed),
}))
const pidvState = computed(() => calculatePidv({
  node: jointNumber.value,
  kp: Number(tuningForm.kp),
  ki: Number(tuningForm.ki),
  kd: Number(tuningForm.kd),
  kv: Number(tuningForm.kv),
}))

const parameterFields = [
  { field: 'acceleration', label: 'ACC', unit: '转/秒²', step: 'any' },
  { field: 'speed', label: 'SPEED', unit: '转/秒', step: 'any' },
  { field: 'currentLimit', label: 'CURRENT', unit: 'A', step: 'any' },
  { field: 'kp', label: 'KP', unit: '', step: '1' },
  { field: 'ki', label: 'KI', unit: '', step: '1' },
  { field: 'kd', label: 'KD', unit: '', step: '1' },
  { field: 'kv', label: 'KV', unit: '', step: '1' },
]

function applyProfileDefaults() {
  const defaults = profile.value.defaults
  Object.assign(tuningForm, defaults, { reducerRatio: profile.value.ratio })
  analysisResult.value = null
  previousSnapshot.value = null
}

function handleJointChange() {
  applyProfileDefaults()
  runAnalysis()
}

function runAnalysis() {
  if (Object.keys(currentErrors.value).length > 0) {
    analysisResult.value = null
    notice.value = '请先修正当前参数'
    return
  }

  analysisResult.value = buildTuningRecommendation({
    joint: selectedJoint.value,
    profile: profileForAnalysis.value,
    symptom: symptom.value,
    severity: severity.value,
    motionState: motionState.value,
    params: { ...tuningForm },
  })
  notice.value = '已生成离线调参建议'
}

function applyRecommendation() {
  if (!analysisResult.value) return
  previousSnapshot.value = { ...tuningForm }
  Object.assign(tuningForm, analysisResult.value.next)
  notice.value = '已应用建议值，原始参数仍可回退'
}

function rollbackRecommendation() {
  if (!previousSnapshot.value) {
    notice.value = '当前没有可回退的参数快照'
    return
  }
  Object.assign(tuningForm, previousSnapshot.value)
  previousSnapshot.value = null
  notice.value = '已回退到应用建议前的参数'
}

function makeRecord() {
  return {
    savedAt: new Date().toISOString(),
    joint: selectedJoint.value,
    hardware: profileForAnalysis.value,
    symptom: symptom.value,
    severity: severity.value,
    motionState: motionState.value,
    currentParameters: { ...tuningForm },
    recommendation: analysisResult.value,
  }
}

function savePlan() {
  const record = makeRecord()
  localStorage.setItem(STORAGE_KEY, JSON.stringify(record))
  savedAt.value = record.savedAt
  notice.value = '调参记录已保存在本机浏览器'
}

function loadPlan() {
  const raw = localStorage.getItem(STORAGE_KEY)
  if (!raw) {
    notice.value = '本机还没有保存的调参记录'
    return
  }

  try {
    const record = JSON.parse(raw)
    selectedJoint.value = record.joint || 'J1'
    applyProfileDefaults()
    symptom.value = record.symptom || 'jitter'
    severity.value = record.severity || 'moderate'
    motionState.value = record.motionState || 'stationary'
    Object.assign(tuningForm, record.currentParameters || {})
    savedAt.value = record.savedAt || ''
    analysisResult.value = record.recommendation || null
    notice.value = '已载入本机保存的调参记录'
  } catch {
    notice.value = '保存记录无法读取，请重新建立记录'
  }
}

function exportPlan() {
  const record = makeRecord()
  const blob = new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `${selectedJoint.value}-调参记录.json`
  anchor.click()
  URL.revokeObjectURL(url)
  notice.value = '调参记录已导出'
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    notice.value = '命令已复制'
  } catch {
    notice.value = '复制失败，请手动选择命令'
  }
}

function errorFor(field) {
  return currentErrors.value[field] || ''
}

function parameterLabel(field) {
  return getParameterMeta(field).label
}

function parameterUnit(field) {
  return getParameterMeta(field).unit
}

function formatSavedAt(value) {
  if (!value) return ''
  return new Date(value).toLocaleString('zh-CN', { hour12: false })
}

onMounted(() => {
  const raw = localStorage.getItem(STORAGE_KEY)
  if (raw) loadPlan()
  else runAnalysis()
})
</script>

<template>
  <main class="app-shell">
    <header class="page-header">
      <div>
        <p class="eyebrow">T3 机械臂离线工具</p>
        <h1>参数调优助手</h1>
        <p class="page-summary">根据关节硬件、运动阶段和现场现象，生成保守、可回退的参数调整建议。</p>
      </div>
      <div class="header-badge">
        <span class="status-dot"></span>
        纯离线分析
      </div>
    </header>

    <section class="offline-panel">
      <strong>离线模式</strong>
      <span>本工具不连接设备、不发送命令，所有规则和记录只保存在当前浏览器。</span>
    </section>

    <section class="hardware-panel">
      <div class="section-heading">
        <div>
          <p class="eyebrow">硬件映射</p>
          <h2>先选择需要分析的关节</h2>
        </div>
        <span class="mapping-badge">按你提供的装配关系</span>
      </div>

      <div class="hardware-grid">
        <label class="field">
          <span>关节</span>
          <select id="selected-joint" name="selectedJoint" v-model="selectedJoint" @change="handleJointChange">
            <option v-for="joint in JOINT_OPTIONS" :key="joint" :value="joint">{{ joint }}</option>
          </select>
          <small>J1～J3 为 42 电机，J4～J7 为 35 电机</small>
        </label>
        <div class="hardware-detail">
          <span>电机</span>
          <strong>{{ profile.motor }}</strong>
        </div>
        <div class="hardware-detail">
          <span>减速机</span>
          <strong>{{ profile.reducer }}</strong>
        </div>
        <label class="field">
          <span>标称减速比</span>
          <div class="input-with-unit">
            <input id="reducer-ratio" name="reducerRatio" v-model.number="tuningForm.reducerRatio" type="number" min="0.01" step="any" />
            <b>:1</b>
          </div>
          <small>可按实测机械数据修正</small>
          <em v-if="errorFor('reducerRatio')">{{ errorFor('reducerRatio') }}</em>
        </label>
      </div>
      <p class="hardware-note">{{ profile.note }} 当前电流上限仅作上位机策略参考，最终以实际板卡配置、电流反馈和温升为准。</p>
    </section>

    <section class="tuning-grid">
      <article class="calculator-card">
        <div class="card-heading">
          <div>
            <p class="card-index">01</p>
            <h2>现场现象</h2>
          </div>
          <span class="unit-chip">INPUT</span>
        </div>
        <p class="card-description">选择最接近的现象和发生阶段。建议每次只处理一类问题，固定同一段动作复测。</p>

        <div class="form-grid">
          <label class="field">
            <span>主要现象</span>
            <select id="symptom" name="symptom" v-model="symptom">
              <option v-for="item in SYMPTOM_OPTIONS" :key="item.value" :value="item.value">{{ item.label }}</option>
            </select>
          </label>
          <label class="field">
            <span>发生阶段</span>
            <select id="motion-state" name="motionState" v-model="motionState">
              <option v-for="item in MOTION_STATE_OPTIONS" :key="item.value" :value="item.value">{{ item.label }}</option>
            </select>
          </label>
          <label class="field">
            <span>严重程度</span>
            <select id="severity" name="severity" v-model="severity">
              <option v-for="item in SEVERITY_OPTIONS" :key="item.value" :value="item.value">{{ item.label }}</option>
            </select>
          </label>
        </div>

        <h3 class="subheading">当前参数</h3>
        <div class="parameter-grid">
          <label v-for="item in parameterFields" :key="item.field" class="field">
            <span>{{ parameterLabel(item.field) }}</span>
            <div class="input-with-unit">
              <input :id="`parameter-${item.field}`" :name="item.field" v-model.number="tuningForm[item.field]" type="number" :min="item.field === 'currentLimit' ? 0.001 : 0" :step="item.step" />
              <b v-if="parameterUnit(item.field)">{{ parameterUnit(item.field) }}</b>
            </div>
            <em v-if="errorFor(item.field)">{{ errorFor(item.field) }}</em>
          </label>
        </div>

        <div v-if="accelerationState.result && pidvState.result" class="basic-result-panel">
          <div class="basic-result-heading">
            <h3 class="subheading">基础计算结果</h3>
            <span>跟随当前 ACC、SPEED 和 PIDV 输入更新</span>
          </div>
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
          <div class="gain-list compact-gain-list">
            <div v-for="field in ['kp', 'ki', 'kd', 'kv']" :key="field" class="gain-row">
              <span>{{ field.toUpperCase() }}</span>
              <strong>{{ pidvState.result[field] }}</strong>
              <div class="gain-track"><i :style="{ width: `${pidvState.result[`${field}Percent`]}%` }"></i></div>
              <small>{{ formatNumber(pidvState.result[`${field}Percent`], 1) }}%</small>
            </div>
          </div>
          <div class="command-row">
            <code>{{ accelerationState.result.command }}</code>
            <button class="copy-button" type="button" @click="copyText(accelerationState.result.command)">复制</button>
          </div>
          <div class="command-row">
            <code>{{ pidvState.result.command }}</code>
            <button class="copy-button" type="button" @click="copyText(pidvState.result.command)">复制</button>
          </div>
        </div>

        <div class="card-actions">
          <button class="primary-button" type="button" @click="runAnalysis">分析并生成建议</button>
          <button class="text-button" type="button" @click="applyProfileDefaults">恢复当前关节默认值</button>
        </div>
      </article>

      <article class="calculator-card recommendation-card">
        <div class="card-heading">
          <div>
            <p class="card-index">02</p>
            <h2>调参建议</h2>
          </div>
          <span class="unit-chip accent">ADVISOR</span>
        </div>

        <div v-if="analysisResult" class="recommendation-content">
          <div class="recommendation-title">
            <strong>{{ analysisResult.title }}</strong>
            <span>{{ analysisResult.summary }}</span>
          </div>
          <p class="recommendation-reason">{{ analysisResult.reason }}</p>
          <div class="warning-panel">{{ analysisResult.warning }}</div>

          <div class="change-table">
            <div class="change-row change-header">
              <span>参数</span>
              <span>原值</span>
              <span>建议值</span>
              <span>方向</span>
            </div>
            <div v-for="change in analysisResult.changes" :key="change.field" class="change-row">
              <span>{{ change.label }}<small v-if="change.unit">{{ change.unit }}</small></span>
              <strong>{{ change.before }}</strong>
              <strong class="after-value">{{ change.after }}</strong>
              <span>{{ change.direction }} {{ Math.abs(Number(change.delta)) }}</span>
            </div>
          </div>

          <h3 class="subheading">建议操作顺序</h3>
          <ol class="steps-list">
            <li v-for="step in analysisResult.steps" :key="step">{{ step }}</li>
          </ol>

          <div class="command-stack">
            <div v-for="command in analysisResult.commands.limitParts" :key="command" class="command-row">
              <code>{{ command }}</code>
              <button class="copy-button" type="button" @click="copyText(command)">复制</button>
            </div>
            <div class="command-row">
              <code>{{ analysisResult.commands.pid }}</code>
              <button class="copy-button" type="button" @click="copyText(analysisResult.commands.pid)">复制</button>
            </div>
          </div>

          <div class="card-actions">
            <button class="primary-button" type="button" @click="applyRecommendation">应用建议值</button>
            <button class="text-button" type="button" @click="rollbackRecommendation">回退上一版本</button>
          </div>
        </div>
        <div v-else class="empty-state">输入当前参数后点击“分析并生成建议”。</div>
      </article>
    </section>

    <section class="record-panel">
      <div>
        <p class="eyebrow">记录</p>
        <h2>保存每次调整前后的参数</h2>
        <p v-if="savedAt" class="saved-text">最近记录：{{ formatSavedAt(savedAt) }}</p>
      </div>
      <div class="record-actions">
        <button class="primary-button" type="button" @click="savePlan">保存到本机</button>
        <button class="text-button" type="button" @click="loadPlan">载入记录</button>
        <button class="text-button" type="button" @click="exportPlan">导出 JSON</button>
      </div>
    </section>

    <section class="formula-panel">
      <div>
        <p class="eyebrow">调参边界</p>
        <h2>建议需要实测确认</h2>
      </div>
      <div class="formula-list">
        <p>每次只修改一组参数，记录原值、建议值、负载、温升和是否触发堵转。</p>
        <p>抖动、噪声、卡顿和发热可能由机械阻力、编码器校准、供电或线缆引起，软件建议不能替代硬件排查。</p>
        <p>工具不自动整定 PID，也不会把减速比直接换算成最佳 PID。</p>
        <p>目标是给出可回退的调节起点，而不是宣称一次调整必然解决问题。</p>
      </div>
    </section>

    <div v-if="notice" class="copy-notice" role="status">{{ notice }}</div>
  </main>
</template>
