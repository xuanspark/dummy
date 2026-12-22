<script setup>
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import packageInfo from '../package.json'
import multiAxisRobotLogo from '../logo/多轴机械臂.svg'
import {
  HARDWARE_PRESETS,
  JOINT_OPTIONS,
  MOTOR_OPTIONS,
  REDUCER_OPTIONS,
  REDUCER_RATIO_OPTIONS,
  getHardwarePresetForJoint,
  getHardwareCombinationProfile,
  getHardwareCharacteristics,
  getJointProfile,
} from './utils/hardwareProfiles'
import {
  ACCELERATION_MAX,
  ACCELERATION_MIN,
  PID_MAX,
  SPEED_MAX,
  calculateAcceleration,
  calculatePidv,
  formatNumber,
} from './utils/calculations'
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
  parseAiJsonText,
  requestAiChat,
  requestAiConnectionTest,
  requestAiModels,
  requestAiRecommendation,
} from './utils/aiClient'
import {
  DEVICE_BAUDRATE_OPTIONS,
  DeviceClientError,
  connectDevice,
  disconnectDevice,
  getDeviceParameters,
  getDeviceStatus,
  listDevicePorts,
} from './utils/deviceClient'
import {
  buildDeviceParameterMemory,
  extractDeviceParameterValues,
  getMemoryJointParameters,
} from './utils/deviceMemory'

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
let analysisContextVersion = 0
let analysisRerunPending = false
const chatMessages = ref([])
const chatDraft = ref('')
const chatLoading = ref(false)
const chatMessagesElement = ref(null)
const showAiSettings = ref(false)
const isMinimized = ref(false)
const windowStatus = ref('')
const aiTestLoading = ref(false)
const aiTestMessage = ref('')
const aiModelsLoading = ref(false)
const aiModelsMessage = ref('')
const aiModelOptions = ref([])
const aiConfig = reactive({ ...DEFAULT_AI_CONFIG })
const showDevicePanel = ref(false)
const devicePorts = ref([])
const devicePort = ref('')
const deviceBaudrate = ref(115200)
const deviceLoading = ref(false)
const deviceMessage = ref('')
const deviceSnapshot = ref(null)
const deviceParameterMemory = ref({ sampledAt: '', source: '', sessionId: '', joints: {} })
const parameterSource = ref('本地默认')
const restoringSavedPlan = ref(false)
const deviceStatus = reactive({
  connected: false,
  port: '',
  baudrate: 115200,
  sampledAt: '',
})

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
const currentErrors = computed(() => validateTuningForm(tuningForm, profileForAnalysis.value))

function getSelectedHardwareNote(baseProfile) {
  const ratio = Number(tuningForm.reducerRatio)
  const matchesJointDefault = baseProfile.motor === selectedMotor.value
    && baseProfile.reducer === selectedReducer.value
    && baseProfile.ratio === ratio

  if (matchesJointDefault) return baseProfile.note
  return `当前选择为 ${selectedMotor.value}、${selectedReducer.value}、${ratio}:1。请以当前下拉配置、实机负载和温升结果复核调参效果。`
}

const profileForAnalysis = computed(() => ({
  ...getHardwareCombinationProfile(
    profile.value,
    selectedMotor.value,
    selectedReducer.value,
    Number(tuningForm.reducerRatio),
  ),
  note: getSelectedHardwareNote(profile.value),
}))
const jointNumber = computed(() => Number(selectedJoint.value.replace('J', '')))
const accelerationState = computed(() => calculateAcceleration({
  node: jointNumber.value,
  acceleration: Number(tuningForm.acceleration),
  targetSpeed: Number(tuningForm.speed),
  profile: profileForAnalysis.value,
}))
const pidvState = computed(() => calculatePidv({
  node: jointNumber.value,
  kp: Number(tuningForm.kp),
  ki: Number(tuningForm.ki),
  kd: Number(tuningForm.kd),
  kv: Number(tuningForm.kv),
  profile: profileForAnalysis.value,
}))

const deviceParameterValues = computed(() => extractDeviceParameterValues(
  getMemoryJointParameters(deviceParameterMemory.value, selectedJoint.value),
))

const allNodeParameterValues = computed(() => Object.fromEntries(
  JOINT_OPTIONS.map((joint) => {
    const parameters = getMemoryJointParameters(deviceParameterMemory.value, joint)
    return [joint, parameters ? extractDeviceParameterValues(parameters) : null]
  }),
))

const deviceCacheLabel = computed(() => {
  if (!Object.keys(deviceParameterMemory.value.joints || {}).length) return '未读取实机'
  const sampledAt = deviceParameterMemory.value.sampledAt
    ? new Date(deviceParameterMemory.value.sampledAt).toLocaleString('zh-CN', { hour12: false })
    : '时间未知'
  return `实机缓存 ${sampledAt}`
})

const cachedJointCount = computed(() => Object.keys(deviceParameterMemory.value.joints || {}).length)

const parameterFields = [
  { field: 'acceleration', label: 'ACC', unit: '转/秒²', step: 'any' },
  { field: 'speed', label: 'SPEED', unit: '转/秒', step: 'any' },
  { field: 'currentLimit', label: 'CURRENT', unit: 'A', step: 'any' },
  { field: 'kp', label: 'KP', unit: '', step: '1' },
  { field: 'ki', label: 'KI', unit: '', step: '1' },
  { field: 'kd', label: 'KD', unit: '', step: '1' },
  { field: 'kv', label: 'KV', unit: '', step: '1' },
]

const PIDV_FIELDS = Object.freeze(['kp', 'ki', 'kd', 'kv'])

const recommendationRows = computed(() => {
  if (!analysisResult.value) return []

  const changedRows = analysisResult.value.changes || []
  const changedByField = new Map(changedRows.map((change) => [change.field, change]))
  const pidvRows = PIDV_FIELDS.map((field) => {
    const changed = changedByField.get(field)
    const before = changed?.before ?? tuningForm[field]
    const after = changed?.after ?? analysisResult.value.next?.[field] ?? before
    return {
      ...(changed || {}),
      field,
      label: parameterLabel(field),
      unit: '',
      before,
      after,
      actual: deviceParameterValues.value[field],
      actualDelta: deviceParameterValues.value[field] === undefined
        ? null
        : Number(after) - Number(deviceParameterValues.value[field]),
      delta: changed?.delta ?? 0,
      direction: changed?.direction ?? '保持',
    }
  })
  const otherRows = changedRows
    .filter((change) => !PIDV_FIELDS.includes(change.field))
    .map((change) => ({
      ...change,
      actual: deviceParameterValues.value[change.field],
      actualDelta: deviceParameterValues.value[change.field] === undefined
        ? null
        : Number(change.after) - Number(deviceParameterValues.value[change.field]),
    }))
  return [...pidvRows, ...otherRows]
})

function applyHardwarePreset(preset, resetParameters = true) {
  const nextJoint = preset.joints.includes(selectedJoint.value) ? selectedJoint.value : preset.joints[0]
  selectedJoint.value = nextJoint
  selectedMotor.value = preset.motor
  selectedReducer.value = preset.reducer

  if (resetParameters) {
    const defaults = getJointProfile(nextJoint).defaults
    Object.assign(tuningForm, defaults, { reducerRatio: preset.ratio })
    parameterSource.value = '本地默认'
  } else {
    tuningForm.reducerRatio = preset.ratio
    const currentLimitMax = getHardwareCombinationProfile(
      getJointProfile(nextJoint),
      preset.motor,
      preset.reducer,
      preset.ratio,
    ).currentLimitMax
    if (Number(tuningForm.currentLimit) > currentLimitMax) {
      tuningForm.currentLimit = currentLimitMax
    }
  }

  const currentLimitMax = profileForAnalysis.value.currentLimitMax
  if (Number(tuningForm.currentLimit) > currentLimitMax) {
    tuningForm.currentLimit = currentLimitMax
  }

  analysisResult.value = null
  previousSnapshot.value = null
  resetChat()
  analysisContextVersion += 1
  runAnalysis()
}

function applyProfileDefaults() {
  applyHardwarePreset(getHardwarePresetForJoint(selectedJoint.value))
}

function handleJointChange(nextJoint) {
  selectedJoint.value = nextJoint
  const preset = getHardwarePresetForJoint(nextJoint)
  selectedMotor.value = preset.motor
  selectedReducer.value = preset.reducer
  Object.assign(tuningForm, getJointProfile(nextJoint).defaults, { reducerRatio: preset.ratio })
  parameterSource.value = '本地默认'
  const cachedParameters = getMemoryJointParameters(deviceParameterMemory.value, nextJoint)
  if (cachedParameters) {
    applyDeviceParametersToForm(cachedParameters, '实机缓存', false, false)
  }
  analysisResult.value = null
  previousSnapshot.value = null
  resetChat()
  analysisContextVersion += 1
  runAnalysis()
}

function handleHardwareChange(field, value) {
  if (field === 'motor') selectedMotor.value = value
  if (field === 'reducer') selectedReducer.value = value
  if (field === 'ratio') tuningForm.reducerRatio = Number(value)
  parameterSource.value = '手动编辑'
  const currentLimitMax = profileForAnalysis.value.currentLimitMax
  if (Number(tuningForm.currentLimit) > currentLimitMax) {
    tuningForm.currentLimit = currentLimitMax
  }
  analysisResult.value = null
  previousSnapshot.value = null
  resetChat()
  analysisContextVersion += 1
  runAnalysis()
}

function markManualEdit() {
  parameterSource.value = '手动编辑'
}

watch([symptom, severity, motionState], () => {
  if (restoringSavedPlan.value) return
  analysisResult.value = null
  previousSnapshot.value = null
  resetChat()
  analysisContextVersion += 1
  void runAnalysis()
})

function normalizePort(port) {
  if (typeof port === 'string') return { device: port, label: port }
  const device = port?.device || port?.port || port?.name || ''
  const description = port?.description || port?.product || port?.manufacturer || port?.name || ''
  return {
    ...port,
    device,
    label: description ? `${device}（${description}）` : device,
  }
}

function applyDeviceStatus(payload) {
  const status = payload?.status || payload || {}
  const hasConnection = status.connected !== undefined || status.port_open !== undefined
  const hasPort = status.port !== undefined || status.device !== undefined
  const hasBaudrate = status.baudrate !== undefined
  const next = {}
  if (hasConnection) next.connected = Boolean(status.connected || status.port_open)
  if (hasPort) next.port = status.port || status.device || devicePort.value || ''
  if (hasBaudrate) next.baudrate = Number(status.baudrate || 115200)
  if (status.sampledAt || status.sampled_at || status.readAt) {
    next.sampledAt = status.sampledAt || status.sampled_at || status.readAt
  }
  Object.assign(deviceStatus, next)
}

async function refreshDevicePorts() {
  deviceLoading.value = true
  deviceMessage.value = '正在读取可用串口'
  try {
    const payload = await listDevicePorts()
    const rows = Array.isArray(payload) ? payload : payload?.ports || []
    devicePorts.value = rows.map(normalizePort).filter((port) => port.device)
    if (!devicePort.value && devicePorts.value.length > 0) {
      devicePort.value = devicePorts.value[0].device
    }
    deviceMessage.value = devicePorts.value.length > 0
      ? `已发现 ${devicePorts.value.length} 个可用串口`
      : '没有发现可用串口，请检查 USB 连接'
  } catch (error) {
    deviceMessage.value = error instanceof DeviceClientError
      ? error.message
      : '无法读取串口列表，将继续使用离线功能'
  } finally {
    deviceLoading.value = false
  }
}

async function openDevicePanel() {
  showDevicePanel.value = true
  await refreshDevicePorts()
  try {
    applyDeviceStatus(await getDeviceStatus())
  } catch {
    deviceStatus.connected = false
  }
}

async function connectHardware() {
  if (!devicePort.value) {
    deviceMessage.value = '请先选择实机串口'
    return
  }

  deviceLoading.value = true
  deviceMessage.value = '正在连接实机'
  try {
    const payload = await connectDevice({
      port: devicePort.value,
      baudrate: Number(deviceBaudrate.value),
    })
    applyDeviceStatus(payload)
    deviceMessage.value = '实机已连接，可以读取参数'
  } catch (error) {
    deviceMessage.value = error instanceof DeviceClientError
      ? error.message
      : '实机连接失败，已保留离线计算功能'
    deviceStatus.connected = false
  } finally {
    deviceLoading.value = false
  }
}

async function disconnectHardware() {
  deviceLoading.value = true
  deviceMessage.value = '正在断开实机'
  try {
    const payload = await disconnectDevice()
    applyDeviceStatus(payload)
    deviceStatus.connected = false
    deviceMessage.value = Object.keys(deviceParameterMemory.value.joints || {}).length
      ? '实机已断开，仍保留本次回读缓存，可继续离线分析'
      : '实机已断开，当前使用离线参数'
  } catch (error) {
    deviceMessage.value = error instanceof DeviceClientError
      ? error.message
      : '实机断开失败，请检查后端状态'
  } finally {
    deviceLoading.value = false
  }
}

function unwrapParameter(value) {
  if (value && typeof value === 'object') {
    return value.applied ?? value.value ?? value.configured ?? value.raw
  }
  return value
}

function getDeviceJointParameters(snapshot) {
  return getMemoryJointParameters(deviceParameterMemory.value, selectedJoint.value)
    || getMemoryJointParameters(buildDeviceParameterMemory(snapshot), selectedJoint.value)
    || null
}

const deviceParameterRows = computed(() => {
  const joints = deviceParameterMemory.value.joints || {}
  return Object.entries(joints)
    .map(([joint, parameters]) => ({ joint, ...parameters }))
    .sort((left, right) => left.joint.localeCompare(right.joint, undefined, { numeric: true }))
})

function formatDeviceParameter(value) {
  if (value && typeof value === 'object') {
    const configured = value.configured
    const applied = value.applied
    if (configured !== undefined && applied !== undefined) {
      const configuredText = formatNumber(configured)
      const appliedText = formatNumber(applied)
      return `${configuredText}/${appliedText}`
    }
    if (value.value !== undefined) return formatNumber(value.value)
  }
  return value === undefined || value === null ? '—' : formatNumber(value)
}

async function readHardwareParameters() {
  if (!deviceStatus.connected) {
    deviceMessage.value = '请先连接实机，再读取参数'
    return
  }

  deviceLoading.value = true
  deviceMessage.value = '正在读取实机参数'
  try {
    const payload = await getDeviceParameters()
    deviceSnapshot.value = payload
    deviceParameterMemory.value = buildDeviceParameterMemory(payload)
    applyDeviceStatus(payload)
    const warningCount = Array.isArray(payload?.warnings) ? payload.warnings.length : 0
    deviceMessage.value = warningCount > 0
      ? `参数读取完成，有 ${warningCount} 条校验提示`
      : `参数读取完成，已缓存 ${Object.keys(deviceParameterMemory.value.joints).length} 个节点`
  } catch (error) {
    deviceMessage.value = error instanceof DeviceClientError
      ? error.message
      : '实机参数读取失败，当前仍可使用离线参数'
  } finally {
    deviceLoading.value = false
  }
}

function applyDeviceParametersToForm(params, sourceLabel = '实机缓存', announce = true, shouldAnalyze = true) {
  if (!params) {
    if (announce) deviceMessage.value = '没有当前节点的实机参数，请先读取完整参数'
    return false
  }

  const values = extractDeviceParameterValues(params)
  const skipped = []
  const next = {}
  for (const [field, value] of Object.entries(values)) {
    const rawParameter = params[field]
      || params[field.toUpperCase()]
      || (field === 'currentLimit' ? params.current : null)
      || (field === 'acceleration' ? params.acc : null)
    if (!Number.isFinite(value)) continue
    if (rawParameter?.outOfRange === true) {
      skipped.push(field.toUpperCase())
      continue
    }
    if (field === 'acceleration' && (value < ACCELERATION_MIN || value > ACCELERATION_MAX)) {
      skipped.push('ACC')
      continue
    }
    if (field === 'speed' && (value < 0 || value > 30)) {
      skipped.push('SPEED')
      continue
    }
    if (field === 'currentLimit' && (value < 0.001 || value > profileForAnalysis.value.currentLimitMax)) {
      skipped.push('CURRENT')
      continue
    }
    if (['kp', 'ki', 'kd', 'kv'].includes(field) && (value < 0 || value > 5000)) {
      skipped.push(field.toUpperCase())
      continue
    }
    next[field] = value
  }

  if (Object.keys(next).length === 0) {
    if (announce) deviceMessage.value = '当前节点的实机回执缺少可用参数'
    return false
  }

  Object.assign(tuningForm, next)
  parameterSource.value = sourceLabel
  analysisResult.value = null
  analysisSource.value = sourceLabel
  if (announce) {
    deviceMessage.value = skipped.length > 0
      ? `${selectedJoint.value} ${sourceLabel}已载入，已跳过越界字段：${skipped.join('、')}`
      : `${selectedJoint.value} ${sourceLabel}已载入，可继续进行本地或 AI 分析`
  }
  if (shouldAnalyze) runAnalysis()
  return true
}

function loadHardwareParameters() {
  applyDeviceParametersToForm(getDeviceJointParameters(deviceSnapshot.value), '实机缓存')
}

function getAnalysisContext() {
  return {
    joint: selectedJoint.value,
    profile: profileForAnalysis.value,
    symptom: symptom.value,
    severity: severity.value,
    motionState: motionState.value,
    params: { ...tuningForm },
    actualParams: { ...deviceParameterValues.value },
    allNodeParams: allNodeParameterValues.value,
    parameterSource: parameterSource.value,
  }
}

function createWelcomeMessage() {
  return {
    id: `assistant-${Date.now()}`,
    role: 'assistant',
    source: '本地分析',
    content: `你好，我可以根据 ${selectedJoint.value} 的硬件、现象和当前参数给出调参建议。当前为 ${profileForAnalysis.value.motor}，${profileForAnalysis.value.reducer}，减速比 ${profileForAnalysis.value.ratio}:1。你可以直接问我“应该先调整哪个参数？”`,
  }
}

function resetChat() {
  chatMessages.value = [createWelcomeMessage()]
  chatDraft.value = ''
}

async function scrollChatToBottom() {
  await nextTick()
  const element = chatMessagesElement.value
  if (element) element.scrollTop = element.scrollHeight
}

watch(chatMessages, scrollChatToBottom, { deep: true })

function toggleMinimize() {
  isMinimized.value = !isMinimized.value
  windowStatus.value = isMinimized.value ? '计算器已最小化' : ''
}

function closeApp() {
  window.close()
  windowStatus.value = '当前浏览器不允许页面自动关闭，请手动关闭标签页'
}

function trimChatMessages() {
  const maximumMessages = 4
  if (chatMessages.value.length > maximumMessages) {
    chatMessages.value = chatMessages.value.slice(-maximumMessages)
  }
}

function getChatMessages() {
  const context = buildAiContext(getAnalysisContext())
  const systemMessage = [
    aiConfig.systemPrompt || '你是机械臂参数调试助手。请用中文简洁回答，结合当前硬件和参数给出安全、可回退的建议。不要直接下发硬件控制命令。',
    `当前调参上下文：${JSON.stringify(context)}`,
  ].join('\n')
  const history = chatMessages.value.slice(-6).map((message) => ({
    role: message.role,
    content: message.content,
  }))
  return [{ role: 'system', content: systemMessage }, ...history]
}

function buildLocalChatReply(question, context) {
  const recommendation = buildLocalAnalysis(context)
  const changes = recommendation.changes
    .map((change) => `${change.label} ${change.before}→${change.after}`)
    .join('、')
  return [
    `离线分析：针对“${question}”，当前是 ${context.joint}，${context.profile.motor}，${context.profile.reducer}。`,
    `${recommendation.title}。${recommendation.reason}`,
    `建议先调整 ${changes}。${recommendation.steps.slice(0, 2).join('；')}`,
    context.profile.note,
  ].join(' ')
}

function formatChatReply(text, context) {
  const cleaned = String(text || '').trim()
  if (!cleaned) return 'AI 没有返回可显示的内容，请换一种问法。'

  try {
    const recommendation = normalizeAiRecommendation({
      recommendation: parseAiJsonText(cleaned),
      ...context,
    })
    analysisResult.value = recommendation
    analysisSource.value = 'AI 分析'
    return `${recommendation.title}。${recommendation.summary} ${recommendation.steps.slice(0, 2).join('；')}`
  } catch {
    return cleaned
  }
}

async function sendChatMessage() {
  const question = chatDraft.value.trim()
  if (!question || chatLoading.value) return

  const context = getAnalysisContext()
  chatDraft.value = ''
  chatMessages.value.push({
    id: `user-${Date.now()}`,
    role: 'user',
    source: '用户',
    content: question,
  })
  trimChatMessages()
  chatLoading.value = true

  let reply = ''
  let source = '本地分析'
  try {
    if (aiConfig.enabled) {
      reply = formatChatReply(await requestAiChat({
        config: aiConfig,
        messages: getChatMessages(),
      }), context)
      source = 'AI 分析'
      notice.value = 'AI 对话已生成回复'
    } else {
      reply = buildLocalChatReply(question, context)
      notice.value = 'AI 未启用，已使用本地离线回复'
    }
  } catch (error) {
    const message = error instanceof AiClientError ? error.message : 'AI 暂时不可用'
    reply = `${buildLocalChatReply(question, context)}（${message}）`
    notice.value = `AI 不可用，已切换本地对话：${message}`
  } finally {
    chatMessages.value.push({
      id: `assistant-${Date.now()}`,
      role: 'assistant',
      source,
      content: reply,
    })
    trimChatMessages()
    chatLoading.value = false
  }
}

function buildLocalAnalysis(context) {
  return buildTuningRecommendation(context)
}

async function runAnalysis() {
  if (analysisLoading.value) {
    analysisRerunPending = true
    return
  }
  if (Object.keys(currentErrors.value).length > 0) {
    analysisResult.value = null
    notice.value = '请先修正当前参数'
    return
  }

  analysisLoading.value = true
  const requestVersion = analysisContextVersion
  const context = getAnalysisContext()

  try {
    if (aiConfig.enabled) {
      try {
        const recommendation = await requestAiRecommendation({
          config: aiConfig,
          context: buildAiContext(context),
        })
        if (requestVersion === analysisContextVersion) {
          analysisResult.value = normalizeAiRecommendation({
            recommendation,
            ...context,
          })
          analysisSource.value = 'AI 分析'
          notice.value = '已生成 AI 调参建议'
        }
        return
      } catch (error) {
        const message = error instanceof AiClientError ? error.message : 'AI 暂时不可用'
        if (requestVersion === analysisContextVersion) {
          analysisResult.value = buildLocalAnalysis(context)
          analysisSource.value = '本地分析'
          analysisResult.value.source = '本地分析'
          notice.value = `AI 不可用，已切换本地分析：${message}`
        }
        return
      }
    }
    if (requestVersion === analysisContextVersion) {
      analysisResult.value = buildLocalAnalysis(context)
      analysisSource.value = '本地分析'
      analysisResult.value.source = '本地分析'
      notice.value = '已生成离线调参建议'
    }
  } finally {
    const shouldRerun = analysisRerunPending || requestVersion !== analysisContextVersion
    analysisRerunPending = false
    analysisLoading.value = false
    if (shouldRerun) void runAnalysis()
  }
}

async function saveAiSettings() {
  const normalized = normalizeAiConfig(aiConfig)
  Object.assign(aiConfig, normalized)
  localStorage.setItem(AI_CONFIG_STORAGE_KEY, JSON.stringify(normalized))
  showAiSettings.value = false
  aiTestMessage.value = ''
  notice.value = normalized.enabled ? 'AI 设置已保存，分析时会优先调用 AI' : 'AI 已关闭，将使用本地离线分析'
  await runAnalysis()
}

const availableAiModels = computed(() => {
  if (aiConfig.model && !aiModelOptions.value.includes(aiConfig.model)) {
    return [aiConfig.model, ...aiModelOptions.value]
  }
  return aiModelOptions.value
})

function clearAiModels() {
  aiModelOptions.value = []
  aiModelsMessage.value = ''
  aiConfig.model = ''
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
  if (!aiConfig.model) {
    aiTestMessage.value = '请先获取并选择模型'
    return
  }

  aiTestLoading.value = true
  aiTestMessage.value = '正在测试接口…'
  try {
    const reply = await requestAiConnectionTest({
      config: normalizeAiConfig(aiConfig),
    })
    aiTestMessage.value = reply
      ? '连接成功，接口已返回可读文本'
      : '连接失败，接口返回了空内容'
  } catch (error) {
    aiTestMessage.value = error instanceof AiClientError ? error.message : '连接失败，请检查配置'
  } finally {
    aiTestLoading.value = false
  }
}

async function fetchAiModels() {
  aiModelsLoading.value = true
  aiModelsMessage.value = '正在从接口获取模型列表…'
  aiTestMessage.value = ''

  try {
    const models = await requestAiModels({
      config: normalizeAiConfig(aiConfig),
    })
    aiModelOptions.value = models
    if (models.length === 0) {
      aiConfig.model = ''
      aiModelsMessage.value = '没有发现可用模型，请检查接口地址、格式和权限'
      return
    }

    if (!models.includes(aiConfig.model)) {
      aiConfig.model = models[0]
    }
    aiModelsMessage.value = `已获取 ${models.length} 个模型，请选择后测试连接`
  } catch (error) {
    aiModelOptions.value = []
    aiConfig.model = ''
    aiModelsMessage.value = error instanceof AiClientError
      ? error.message
      : '获取模型失败，请检查接口配置'
  } finally {
    aiModelsLoading.value = false
  }
}

function applyRecommendation() {
  if (!analysisResult.value) return
  previousSnapshot.value = { ...tuningForm }
  Object.assign(tuningForm, analysisResult.value.next)
  parameterSource.value = '已应用建议'
  notice.value = '已应用建议值，原始参数仍可回退'
}

function rollbackRecommendation() {
  if (!previousSnapshot.value) {
    notice.value = '当前没有可回退的参数快照'
    return
  }
  Object.assign(tuningForm, previousSnapshot.value)
  parameterSource.value = '回退参数'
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

  restoringSavedPlan.value = true
  try {
    const record = JSON.parse(raw)
    selectedJoint.value = record.joint || 'J1'
    const fallbackPreset = getHardwarePresetForJoint(selectedJoint.value)
    const savedHardware = record.hardware || {}
    selectedMotor.value = savedHardware.motor || fallbackPreset.motor
    selectedReducer.value = savedHardware.reducer || fallbackPreset.reducer
    symptom.value = record.symptom || 'jitter'
    severity.value = record.severity || 'moderate'
    motionState.value = record.motionState || 'stationary'
    const savedParameters = { ...(record.currentParameters || {}) }
    Object.assign(tuningForm, {
      ...savedParameters,
      reducerRatio: Number(savedHardware.ratio ?? savedParameters.reducerRatio ?? fallbackPreset.ratio),
    })
    savedAt.value = record.savedAt || ''
    analysisResult.value = record.recommendation || null
    analysisSource.value = record.recommendation?.source || '本地分析'
    parameterSource.value = '已载入记录'
    resetChat()
    notice.value = '已载入本机保存的调参记录'
  } catch {
    notice.value = '保存记录无法读取，请重新建立记录'
  } finally {
    restoringSavedPlan.value = false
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

function parameterMin(field) {
  if (field === 'acceleration') return ACCELERATION_MIN
  if (field === 'currentLimit') return 0.001
  return 0
}

function parameterMax(field) {
  if (field === 'acceleration') return ACCELERATION_MAX
  if (field === 'speed') return SPEED_MAX
  if (field === 'currentLimit') return profileForAnalysis.value.currentLimitMax
  if (['kp', 'ki', 'kd', 'kv'].includes(field)) return PID_MAX
  return undefined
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
  resetChat()
})
</script>

<template>
  <main class="app-shell">
    <header class="compact-block compact-header">
      <div class="compact-brand">
        <img class="compact-brand-mark" :src="multiAxisRobotLogo" alt="机械臂" />
        <span class="compact-brand-copy">
          <strong>机械臂工作台</strong>
          <small>参数计算器 · v{{ packageInfo.version }}</small>
        </span>
      </div>
      <div class="compact-header-actions">
        <button type="button" @click="openDevicePanel">实机读取</button>
        <button type="button" @click="showAiSettings = true">AI 设置</button>
        <button type="button" @click="savePlan">保存</button>
        <button type="button" @click="loadPlan">载入</button>
        <button type="button" @click="exportPlan">导出</button>
      </div>
      <span v-if="windowStatus" class="compact-window-status" role="status">{{ windowStatus }}</span>
      <div class="compact-window-actions" aria-label="窗口操作">
        <button type="button" :aria-label="isMinimized ? '还原' : '最小化'" :title="isMinimized ? '还原' : '最小化'" @click="toggleMinimize">
          {{ isMinimized ? '□' : '−' }}
        </button>
        <button type="button" aria-label="关闭" title="关闭" @click="closeApp">×</button>
      </div>
    </header>

    <template v-if="!isMinimized">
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
        <span>ACC、SPEED、CURRENT、PIDV · {{ parameterSource }} · {{ deviceCacheLabel }}</span>
        <button type="button" @click="applyProfileDefaults">恢复默认</button>
      </div>
      <div class="compact-input-layout">
        <div class="compact-parameter-grid">
          <label v-for="item in parameterFields" :key="item.field" class="compact-parameter-field">
            <span>{{ parameterLabel(item.field) }}</span>
            <div class="compact-input-unit">
              <input :id="`parameter-${item.field}`" :name="item.field" v-model.number="tuningForm[item.field]" type="number" :min="parameterMin(item.field)" :max="parameterMax(item.field)" :step="item.step" @input="markManualEdit" />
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
            <div><span>固件 ACC 子步/s²</span><b>{{ formatNumber(accelerationState.result.accelerationSubsteps, 1) }}</b></div>
            <div><span>关节 ACC °/s²</span><b>{{ formatNumber(accelerationState.result.jointAccelerationDegPerSecondSquared, 3) }}</b></div>
            <div><span>固件 SPEED 子步/s</span><b>{{ formatNumber(accelerationState.result.targetSpeedSubsteps, 1) }}</b></div>
            <div><span>关节目标速度 °/s</span><b>{{ formatNumber(accelerationState.result.jointTargetSpeedDegPerSecond, 3) }}</b></div>
            <div><span>固件达到目标</span><b>{{ formatNumber(accelerationState.result.rampTime, 3) }} 秒</b></div>
            <div><span>减速比</span><b>{{ accelerationState.result.reductionRatio }}:1</b></div>
            <div><span>电机加速距离</span><b>{{ formatNumber(accelerationState.result.distance, 3) }} 圈</b></div>
            <div><span>关节加速距离</span><b>{{ formatNumber(accelerationState.result.jointDistanceDegrees, 3) }} °</b></div>
          </div>
          <div v-if="accelerationState.result && pidvState.result" class="compact-command-list">
            <div class="compact-command-row"><code>{{ accelerationState.result.command }}</code><button type="button" @click="copyText(accelerationState.result.command)">复制</button></div>
            <div class="compact-command-row"><code>{{ pidvState.result.command }}</code><button type="button" @click="copyText(pidvState.result.command)">复制</button></div>
            <div class="compact-hardware-reference">{{ pidvState.result.pidSafetyNote }}</div>
            <div class="compact-formula-note">固件定点公式：eP=clamp(goal-actual,±3200)，eV=clamp((goalVel-actualVel)&gt;&gt;7,±4000)，KV 参与积分累计，输出再限制在 ±CURRENT。</div>
            <div v-if="profileForAnalysis.mappingWarning" class="compact-mapping-warning">{{ profileForAnalysis.mappingWarning }}</div>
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
        <div class="compact-recommendation-caption">{{ analysisSource }} 已自动填入建议值。ACC、SPEED 和 CURRENT 仅作限制或保护，控制建议优先使用 PIDV。实机缓存用于对比，建议不会自动写入控制板。</div>
        <div class="compact-change-table">
          <div class="compact-change-row compact-change-header"><span>参数</span><span>实机值</span><span>当前值</span><span>建议值</span><span>建议差异</span></div>
          <div v-for="change in recommendationRows" :key="change.field" class="compact-change-row">
            <span>{{ change.label }}</span>
            <b>{{ change.actual === undefined ? '未读取' : change.actual }}</b>
            <b>{{ change.before }}</b>
            <b class="compact-after-value">{{ change.after }}</b>
            <span>{{ change.actualDelta === null ? '—' : (change.actualDelta > 0 ? '+' : '') + change.actualDelta }}</span>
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

    <section class="compact-block compact-footer-block" aria-label="AI 对话">
      <div class="compact-footer-column compact-boundary-column ai-chat-panel">
        <div class="compact-section-title compact-section-title-small">
          <strong>AI 对话</strong>
          <span>{{ selectedJoint }} · {{ aiConfig.enabled ? 'AI 优先' : '本地回退' }} · 全节点 {{ cachedJointCount }}/7</span>
          <button type="button" @click="resetChat">清空</button>
        </div>
        <div ref="chatMessagesElement" class="ai-chat-messages" aria-live="polite">
          <div v-for="message in chatMessages" :key="message.id" :class="['ai-chat-message', `ai-chat-message-${message.role}`]" :title="message.content">
            <span>{{ message.source }}</span>
            <p>{{ message.content }}</p>
          </div>
          <div v-if="chatLoading" class="ai-chat-loading">正在思考…</div>
        </div>
        <form class="ai-chat-form" @submit.prevent="sendChatMessage">
          <input v-model="chatDraft" type="text" aria-label="输入问题" placeholder="输入问题，例如：抖动时先调哪个参数？" :disabled="chatLoading" />
          <button class="compact-primary" type="submit" :disabled="chatLoading || !chatDraft.trim()">发送</button>
        </form>
      </div>
    </section>
    </template>

    <div v-if="showDevicePanel" class="device-overlay" role="presentation">
      <section class="device-panel" role="dialog" aria-modal="true" aria-labelledby="device-panel-title">
        <div class="device-heading">
          <div>
            <strong id="device-panel-title">实机参数读取</strong>
            <span>只读取 dummy 实机参数，不会自动写回控制板</span>
          </div>
          <button type="button" class="device-close-button" @click="showDevicePanel = false">关闭</button>
        </div>
        <div class="device-status-row">
          <span :class="['device-status-dot', { connected: deviceStatus.connected }]" aria-hidden="true"></span>
          <strong>{{ deviceStatus.connected ? '已连接' : '未连接' }}</strong>
          <span>{{ deviceStatus.port || '未选择串口' }}</span>
          <span>{{ deviceStatus.baudrate }} 波特</span>
        </div>
        <div class="device-form-grid">
          <label class="device-field">
            <span>实机串口</span>
            <select v-model="devicePort" :disabled="deviceStatus.connected || deviceLoading">
              <option value="">请选择已识别串口</option>
              <option v-for="port in devicePorts" :key="port.device" :value="port.device">{{ port.label }}</option>
            </select>
          </label>
          <label class="device-field">
            <span>波特率</span>
            <select v-model.number="deviceBaudrate" :disabled="deviceStatus.connected || deviceLoading">
              <option v-for="baudrate in DEVICE_BAUDRATE_OPTIONS" :key="baudrate" :value="baudrate">{{ baudrate }}</option>
            </select>
          </label>
        </div>
        <div class="device-actions">
          <button type="button" :disabled="deviceLoading" @click="refreshDevicePorts">刷新串口</button>
          <button v-if="!deviceStatus.connected" class="compact-primary" type="button" :disabled="deviceLoading" @click="connectHardware">连接实机</button>
          <button v-else type="button" :disabled="deviceLoading" @click="disconnectHardware">断开实机</button>
          <button class="compact-primary" type="button" :disabled="deviceLoading || !deviceStatus.connected" @click="readHardwareParameters">读取参数</button>
          <button type="button" :disabled="deviceLoading || !deviceSnapshot" @click="loadHardwareParameters">载入当前节点</button>
        </div>
        <div v-if="deviceMessage" class="device-message" role="status">{{ deviceMessage }}</div>
        <div class="device-cache-message" role="status">{{ deviceCacheLabel }}。切换节点会直接读取对应缓存，点击“读取参数”才会刷新全部节点。</div>
        <div v-if="deviceSnapshot?.warnings?.length" class="device-warning">
          {{ deviceSnapshot.warnings.slice(0, 2).join('；') }}
        </div>
        <div v-if="deviceParameterRows.length" class="device-readout">
          <strong>完整回读（配置值/生效值）</strong>
          <div class="device-readout-grid" role="table" aria-label="实机参数回读结果">
            <span class="device-readout-head">节点</span>
            <span class="device-readout-head">ACC</span>
            <span class="device-readout-head">SPEED</span>
            <span class="device-readout-head">CURRENT</span>
            <span class="device-readout-head">KP</span>
            <span class="device-readout-head">KI</span>
            <span class="device-readout-head">KD</span>
            <span class="device-readout-head">KV</span>
            <template v-for="row in deviceParameterRows" :key="row.joint">
              <span>{{ row.joint }}</span>
              <span>{{ formatDeviceParameter(row.acceleration) }}</span>
              <span>{{ formatDeviceParameter(row.speed) }}</span>
              <span>{{ formatDeviceParameter(row.currentLimit) }}</span>
              <span>{{ formatDeviceParameter(row.kp) }}</span>
              <span>{{ formatDeviceParameter(row.ki) }}</span>
              <span>{{ formatDeviceParameter(row.kd) }}</span>
              <span>{{ formatDeviceParameter(row.kv) }}</span>
            </template>
          </div>
        </div>
        <p class="device-safety-note">读取结果会保留配置值和生效值。发现缺失、重复或越界字段时，只展示并提示，不会直接沿用异常值。</p>
      </section>
    </div>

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
            <select v-model="aiConfig.format" @change="clearAiModels">
              <option v-for="item in AI_FORMAT_OPTIONS" :key="item.value" :value="item.value">{{ item.label }}</option>
            </select>
          </label>
          <label class="ai-setting-field ai-setting-wide">
            <span>接口地址</span>
            <input v-model="aiConfig.baseUrl" type="url" placeholder="https://api.openai.com/v1 或完整接口地址" @input="clearAiModels" />
          </label>
          <label class="ai-setting-field">
            <span>API 密钥</span>
            <input v-model="aiConfig.apiKey" type="password" autocomplete="off" placeholder="本地服务可留空" @input="clearAiModels" />
          </label>
          <div class="ai-setting-field">
            <span>模型名称</span>
            <div class="ai-model-picker">
              <select v-model="aiConfig.model" :disabled="aiModelsLoading" aria-label="选择模型">
                <option value="" disabled>请先获取模型列表</option>
                <option v-for="model in availableAiModels" :key="model" :value="model">{{ model }}</option>
              </select>
              <button type="button" :disabled="aiModelsLoading" @click="fetchAiModels">
                {{ aiModelsLoading ? '获取中…' : '获取模型' }}
              </button>
            </div>
            <small v-if="aiModelsMessage" class="ai-model-message" role="status">{{ aiModelsMessage }}</small>
          </div>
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
        <p class="ai-security-note">密钥只保存在当前浏览器的 localStorage。请求默认通过本地 Rust 后端代理转发到配置的接口地址，AI 不可用时仍可使用离线分析。</p>
        <div v-if="aiTestMessage" class="ai-test-message" role="status">{{ aiTestMessage }}</div>
        <div class="ai-settings-actions">
          <button type="button" :disabled="aiTestLoading || aiModelsLoading || !aiConfig.model" @click="testAiConnection">{{ aiTestLoading ? '测试中…' : '测试连接' }}</button>
          <button type="button" class="compact-primary" @click="saveAiSettings">保存设置</button>
        </div>
      </section>
    </div>
  </main>
</template>
