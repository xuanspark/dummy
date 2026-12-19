<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import {
  HARDWARE_PRESETS,
  JOINT_OPTIONS,
  MOTOR_OPTIONS,
  REDUCER_OPTIONS,
  REDUCER_RATIO_OPTIONS,
  getHardwarePresetForJoint,
  getJointProfile,
} from './utils/hardwareProfiles'
import { calculateAcceleration, calculatePidv, formatNumber } from './utils/calculations'
import {
  MOTION_STATE_OPTIONS,
  SEVERITY_OPTIONS,
  SYMPTOM_OPTIONS,
  buildTuningRecommendation,
  getParameterMeta,
  validateTuningForm,
} from './utils/tuningAdvisor'
import {
  AI_FORMAT_OPTIONS,
  DEFAULT_AI_CONFIG,
  AiClientError,
  buildAiContext,
  normalizeAiConfig,
  normalizeAiRecommendation,
  requestAiRecommendation,
} from './utils/aiClient'

const STORAGE_KEY = 't3-parameter-calculator-tuning-plan'
const AI_CONFIG_STORAGE_KEY = 't3-parameter-calculator-ai-config'

const selectedJoint = ref('J1')
const selectedMotor = ref(MOTOR_OPTIONS[0])
const selectedReducer = ref(REDUCER_OPTIONS[0])
const symptom = ref('jitter')
const severity = ref('moderate')
const motionState = ref('stationary')
const analysisResult = ref(null)
const previousSnapshot = ref(null)
const notice = ref('')
const savedAt = ref('')
const analysisSource = ref('本地分析')
const analysisLoading = ref(false)
const showAiSettings = ref(false)
const aiTestLoading = ref(false)
const aiTestMessage = ref('')
const aiConfig = reactive({ ...DEFAULT_AI_CONFIG })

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

function applyHardwarePreset(preset, resetParameters = true) {
  const nextJoint = preset.joints.includes(selectedJoint.value) ? selectedJoint.value : preset.joints[0]
  selectedJoint.value = nextJoint
  selectedMotor.value = preset.motor
  selectedReducer.value = preset.reducer

  if (resetParameters) {
    const defaults = getJointProfile(nextJoint).defaults
    Object.assign(tuningForm, defaults, { reducerRatio: preset.ratio })
  } else {
    tuningForm.reducerRatio = preset.ratio
    const currentLimitMax = getJointProfile(nextJoint).currentLimitMax
    if (Number(tuningForm.currentLimit) > currentLimitMax) {
      tuningForm.currentLimit = currentLimitMax
    }
  }

  analysisResult.value = null
  previousSnapshot.value = null
}

function applyProfileDefaults() {
  applyHardwarePreset(getHardwarePresetForJoint(selectedJoint.value))
}

function handleJointChange(nextJoint) {
  selectedJoint.value = nextJoint
  applyProfileDefaults()
  runAnalysis()
}

function handleHardwareChange(field, value) {
  const current = {
    motor: field === 'motor' ? value : selectedMotor.value,
    reducer: field === 'reducer' ? value : selectedReducer.value,
    ratio: field === 'ratio' ? Number(value) : Number(tuningForm.reducerRatio),
  }
  const candidates = HARDWARE_PRESETS.filter((preset) => {
    if (field === 'motor') return preset.motor === current.motor
    if (field === 'reducer') return preset.reducer === current.reducer
    return preset.ratio === current.ratio
  })
  const nextPreset = candidates.find((preset) => (
    preset.motor === current.motor
    && preset.reducer === current.reducer
    && preset.ratio === current.ratio
  ))
    || candidates.find((preset) => preset.motor === current.motor)
    || candidates.find((preset) => preset.reducer === current.reducer)
    || candidates.find((preset) => preset.ratio === current.ratio)
    || candidates[0]

  if (!nextPreset) return
  applyHardwarePreset(nextPreset, false)
  runAnalysis()
}

function getAnalysisContext() {
  return {
    joint: selectedJoint.value,
    profile: profileForAnalysis.value,
    symptom: symptom.value,
    severity: severity.value,
    motionState: motionState.value,
    params: { ...tuningForm },
  }
}

function buildLocalAnalysis(context) {
  return buildTuningRecommendation(context)
}

async function runAnalysis() {
  if (analysisLoading.value) return
  if (Object.keys(currentErrors.value).length > 0) {
    analysisResult.value = null
    notice.value = '请先修正当前参数'
    return
  }

  analysisLoading.value = true
  const context = getAnalysisContext()

  try {
    if (aiConfig.enabled) {
      try {
        const recommendation = await requestAiRecommendation({
          config: aiConfig,
          context: buildAiContext(context),
        })
        analysisResult.value = normalizeAiRecommendation({
          recommendation,
          ...context,
        })
        analysisSource.value = 'AI 分析'
        notice.value = '已生成 AI 调参建议'
        return
      } catch (error) {
        const message = error instanceof AiClientError ? error.message : 'AI 暂时不可用'
        analysisResult.value = buildLocalAnalysis(context)
        analysisSource.value = '本地分析'
        analysisResult.value.source = '本地分析'
        notice.value = `AI 不可用，已切换本地分析：${message}`
        return
      }
    }

    analysisResult.value = buildLocalAnalysis(context)
    analysisSource.value = '本地分析'
    analysisResult.value.source = '本地分析'
    notice.value = '已生成离线调参建议'
  } finally {
    analysisLoading.value = false
  }
}

function saveAiSettings() {
  const normalized = normalizeAiConfig(aiConfig)
  Object.assign(aiConfig, normalized)
  localStorage.setItem(AI_CONFIG_STORAGE_KEY, JSON.stringify(normalized))
  showAiSettings.value = false
  aiTestMessage.value = ''
  notice.value = normalized.enabled ? 'AI 设置已保存，分析时会优先调用 AI' : 'AI 已关闭，将使用本地离线分析'
}

function loadAiSettings() {
  const raw = localStorage.getItem(AI_CONFIG_STORAGE_KEY)
  if (!raw) return

  try {
    Object.assign(aiConfig, normalizeAiConfig(JSON.parse(raw)))
  } catch {
    Object.assign(aiConfig, DEFAULT_AI_CONFIG)
  }
}

async function testAiConnection() {
  aiTestLoading.value = true
  aiTestMessage.value = '正在测试接口…'
  try {
    await requestAiRecommendation({
      config: normalizeAiConfig(aiConfig),
      context: buildAiContext({
        joint: selectedJoint.value,
        profile: profileForAnalysis.value,
        symptom: symptom.value,
        severity: severity.value,
        motionState: motionState.value,
        params: { ...tuningForm },
      }),
    })
    aiTestMessage.value = '连接成功，接口已返回可解析的 JSON'
  } catch (error) {
    aiTestMessage.value = error instanceof AiClientError ? error.message : '连接失败，请检查配置'
  } finally {
    aiTestLoading.value = false
  }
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
    const savedParameters = { ...(record.currentParameters || {}) }
    delete savedParameters.reducerRatio
    Object.assign(tuningForm, savedParameters)
    savedAt.value = record.savedAt || ''
    analysisResult.value = record.recommendation || null
    analysisSource.value = record.recommendation?.source || '本地分析'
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
  loadAiSettings()
  const raw = localStorage.getItem(STORAGE_KEY)
  if (raw) loadPlan()
  else runAnalysis()
})
</script>

<template>
  <main class="app-shell">
    <header class="compact-block compact-header">
      <div class="compact-brand">
        <span class="compact-brand-mark">◆</span>
        <strong>机械臂参数调优</strong>
        <small>离线计算器</small>
      </div>
      <div class="compact-header-status">
        <span class="status-dot"></span>
        <span>{{ analysisSource }}</span>
        <b>{{ selectedJoint }}</b>
      </div>
      <div class="compact-header-actions">
        <button type="button" @click="showAiSettings = true">AI 设置</button>
        <button type="button" @click="savePlan">保存</button>
        <button type="button" @click="loadPlan">载入</button>
        <button type="button" @click="exportPlan">导出</button>
      </div>
    </header>

    <section class="compact-block compact-context" aria-label="硬件和现象设置">
      <label class="compact-field">
        <span>节点</span>
        <select id="selected-joint" name="selectedJoint" :value="selectedJoint" @change="handleJointChange($event.target.value)">
          <option v-for="joint in JOINT_OPTIONS" :key="joint" :value="joint">{{ joint }}</option>
        </select>
      </label>
      <label class="compact-field">
        <span>电机</span>
        <select id="motor" name="motor" :value="selectedMotor" @change="handleHardwareChange('motor', $event.target.value)">
          <option v-for="motor in MOTOR_OPTIONS" :key="motor" :value="motor">{{ motor }}</option>
        </select>
      </label>
      <label class="compact-field">
        <span>减速器</span>
        <select id="reducer" name="reducer" :value="selectedReducer" @change="handleHardwareChange('reducer', $event.target.value)">
          <option v-for="reducer in REDUCER_OPTIONS" :key="reducer" :value="reducer">{{ reducer }}</option>
        </select>
      </label>
      <label class="compact-field">
        <span>减速比</span>
        <select id="reducer-ratio" name="reducerRatio" :value="tuningForm.reducerRatio" @change="handleHardwareChange('ratio', $event.target.value)">
          <option v-for="ratio in REDUCER_RATIO_OPTIONS" :key="ratio" :value="ratio">{{ ratio }}:1</option>
        </select>
      </label>
      <label class="compact-field compact-field-wide">
        <span>现象</span>
        <select id="symptom" name="symptom" v-model="symptom">
          <option v-for="item in SYMPTOM_OPTIONS" :key="item.value" :value="item.value">{{ item.label }}</option>
        </select>
      </label>
      <label class="compact-field">
        <span>阶段</span>
        <select id="motion-state" name="motionState" v-model="motionState">
          <option v-for="item in MOTION_STATE_OPTIONS" :key="item.value" :value="item.value">{{ item.label }}</option>
        </select>
      </label>
      <label class="compact-field">
        <span>程度</span>
        <select id="severity" name="severity" v-model="severity">
          <option v-for="item in SEVERITY_OPTIONS" :key="item.value" :value="item.value">{{ item.label }}</option>
        </select>
      </label>
    </section>

    <section class="compact-block compact-input-block" aria-label="当前参数和基础计算">
      <div class="compact-section-title">
        <strong>当前参数</strong>
        <span>ACC、SPEED、CURRENT、PIDV</span>
        <button type="button" @click="applyProfileDefaults">恢复默认</button>
      </div>
      <div class="compact-input-layout">
        <div class="compact-parameter-grid">
          <label v-for="item in parameterFields" :key="item.field" class="compact-parameter-field">
            <span>{{ parameterLabel(item.field) }}</span>
            <div class="compact-input-unit">
              <input :id="`parameter-${item.field}`" :name="item.field" v-model.number="tuningForm[item.field]" type="number" :min="item.field === 'currentLimit' ? 0.001 : 0" :step="item.step" />
              <b v-if="parameterUnit(item.field)">{{ parameterUnit(item.field) }}</b>
            </div>
            <em v-if="errorFor(item.field)">{{ errorFor(item.field) }}</em>
          </label>
        </div>
        <div class="compact-calc-panel">
          <div class="compact-section-title compact-section-title-small">
            <strong>基础计算结果</strong>
            <span>实时更新</span>
          </div>
          <div v-if="accelerationState.result && pidvState.result" class="compact-result-grid">
            <div><span>固件加速度</span><b>{{ formatNumber(accelerationState.result.accelerationSubsteps, 1) }}</b></div>
            <div><span>目标速度</span><b>{{ formatNumber(accelerationState.result.targetSpeedSubsteps, 1) }}</b></div>
            <div><span>达到目标</span><b>{{ formatNumber(accelerationState.result.rampTime, 3) }} 秒</b></div>
            <div><span>加速距离</span><b>{{ formatNumber(accelerationState.result.distance, 3) }} 圈</b></div>
          </div>
          <div v-if="accelerationState.result && pidvState.result" class="compact-command-list">
            <div class="compact-command-row"><code>{{ accelerationState.result.command }}</code><button type="button" @click="copyText(accelerationState.result.command)">复制</button></div>
            <div class="compact-command-row"><code>{{ pidvState.result.command }}</code><button type="button" @click="copyText(pidvState.result.command)">复制</button></div>
          </div>
          <span v-else class="compact-empty">请输入合法参数</span>
        </div>
      </div>
    </section>

    <section class="compact-block compact-recommendation-block" aria-label="调参建议">
      <div class="compact-section-title">
        <strong>调参建议</strong>
        <span v-if="analysisResult">{{ analysisResult.title }} · {{ analysisResult.summary }}</span>
        <span v-else>点击分析生成建议</span>
        <button class="compact-primary" type="button" :disabled="analysisLoading" @click="runAnalysis">
          {{ analysisLoading ? '分析中…' : '分析' }}
        </button>
      </div>
      <div v-if="analysisResult" class="compact-recommendation-body">
        <div class="compact-warning" :title="analysisResult.warning">{{ analysisResult.warning }}</div>
        <div class="compact-change-table">
          <div class="compact-change-row compact-change-header"><span>参数</span><span>原值</span><span>建议值</span><span>方向</span></div>
          <div v-for="change in analysisResult.changes" :key="change.field" class="compact-change-row">
            <span>{{ change.label }}</span>
            <b>{{ change.before }}</b>
            <b class="compact-after-value">{{ change.after }}</b>
            <span>{{ change.direction }}{{ Math.abs(Number(change.delta)) }}</span>
          </div>
        </div>
        <div class="compact-recommendation-actions">
          <span :title="analysisResult.steps.join('；')">顺序：{{ analysisResult.steps.slice(0, 2).join('；') }}</span>
          <button class="compact-primary" type="button" @click="applyRecommendation">应用建议</button>
          <button type="button" @click="rollbackRecommendation">回退</button>
        </div>
      </div>
      <div v-else class="compact-empty">选择现象和当前参数后点击“分析”。</div>
    </section>

    <section class="compact-block compact-footer-block" aria-label="保存和调参边界">
      <div class="compact-footer-column">
        <div class="compact-section-title compact-section-title-small"><strong>本机记录</strong><span>只保存在当前浏览器</span></div>
        <p v-if="savedAt" class="compact-saved-time">最近保存：{{ formatSavedAt(savedAt) }}</p>
        <p class="compact-footer-note">每次只修改一组参数，记录负载、温升和是否堵转。</p>
        <div class="compact-footer-actions">
          <button class="compact-primary" type="button" @click="savePlan">保存到本机</button>
          <button type="button" @click="loadPlan">载入记录</button>
          <button type="button" @click="exportPlan">导出 JSON</button>
        </div>
      </div>
      <div class="compact-footer-column compact-boundary-column">
        <div class="compact-section-title compact-section-title-small"><strong>硬件提示</strong><span>{{ selectedJoint }} · {{ profile.motor }} · {{ profile.reducer }}</span></div>
        <p class="compact-footer-note">{{ profile.note }}</p>
        <p class="compact-footer-note">建议值是可回退的调节起点，仍需结合实际电流反馈、温升和机械阻力复测。</p>
        <div v-if="notice" class="compact-notice" role="status">{{ notice }}</div>
      </div>
    </section>

    <div v-if="showAiSettings" class="ai-settings-overlay" role="presentation">
      <section class="ai-settings-panel" role="dialog" aria-modal="true" aria-labelledby="ai-settings-title">
        <div class="ai-settings-heading">
          <div>
            <strong id="ai-settings-title">AI 设置</strong>
            <span>可选功能，关闭后完全使用本地离线分析</span>
          </div>
          <button type="button" class="ai-close-button" @click="showAiSettings = false">关闭</button>
        </div>
        <div class="ai-settings-grid">
          <label class="ai-setting-field ai-setting-switch">
            <span>启用 AI 分析</span>
            <input v-model="aiConfig.enabled" type="checkbox" />
          </label>
          <label class="ai-setting-field">
            <span>接口格式</span>
            <select v-model="aiConfig.format">
              <option v-for="item in AI_FORMAT_OPTIONS" :key="item.value" :value="item.value">{{ item.label }}</option>
            </select>
          </label>
          <label class="ai-setting-field ai-setting-wide">
            <span>接口地址</span>
            <input v-model="aiConfig.baseUrl" type="url" placeholder="https://api.openai.com/v1 或完整接口地址" />
          </label>
          <label class="ai-setting-field">
            <span>模型名称</span>
            <input v-model="aiConfig.model" type="text" placeholder="例如 gpt-4o-mini" />
          </label>
          <label class="ai-setting-field">
            <span>API 密钥</span>
            <input v-model="aiConfig.apiKey" type="password" autocomplete="off" placeholder="本地服务可留空" />
          </label>
          <label class="ai-setting-field">
            <span>温度</span>
            <input v-model.number="aiConfig.temperature" type="number" min="0" max="2" step="0.1" />
          </label>
          <label class="ai-setting-field">
            <span>超时（毫秒）</span>
            <input v-model.number="aiConfig.timeoutMs" type="number" min="1000" max="120000" step="1000" />
          </label>
          <label class="ai-setting-field ai-setting-wide">
            <span>系统提示词（可选）</span>
            <input v-model="aiConfig.systemPrompt" type="text" placeholder="留空使用内置调参提示词" />
          </label>
        </div>
        <p class="ai-security-note">密钥只保存在当前浏览器的 localStorage。浏览器直连接口会让密钥暴露给当前页面，生产环境建议使用后端代理。</p>
        <div v-if="aiTestMessage" class="ai-test-message" role="status">{{ aiTestMessage }}</div>
        <div class="ai-settings-actions">
          <button type="button" :disabled="aiTestLoading" @click="testAiConnection">{{ aiTestLoading ? '测试中…' : '测试连接' }}</button>
          <button type="button" class="compact-primary" @click="saveAiSettings">保存设置</button>
        </div>
      </section>
    </div>
  </main>
</template>
