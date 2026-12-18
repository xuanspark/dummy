import { computed, nextTick, onActivated, onDeactivated, ref, watch } from 'vue'
import { jointLimits, newPoint, request, taskNames } from '../api.js'
import { activeFault, movementAllowed } from '../diagnostics.mjs'
import { usePrograms } from './Programs.js'
import { useCapture } from './Capture.js'

function handValue(point) {
  if (point.hand_action === 'none') return ''
  if (point.hand_action === 'open') return 100
  if (point.hand_action === 'close') return 0
  return point.hand_percent
}

function changeHand(point, value) {
  point.hand_action = value === '' ? 'none' : 'percent'
  point.hand_percent = value === '' ? 0 : Number(value)
}

async function changeMode(mode) {
  const enabled = mode !== 'OFF'
  const result = await request('/teach/mode', 'POST', {
    enabled, mode, supported_by_operator: mode === 'DRAG',
  })
  if (!result?.connected || result.teaching !== enabled ||
      result.teach_mode !== mode || result.enabled !== (mode !== 'DRAG')) {
    throw new Error('未收到匹配的示教状态，请核对设备反馈')
  }
  return result
}

export default {
  name: 'Teaching',
  props: { bench: { type: Object, required: true } },
  setup({ bench }) {
    const { state } = bench
    const visible = ref(true)
    const sheet = ref(null)
    const teaching = computed(() => Boolean(state.status.connected && state.status.teaching))
    const mode = computed(() => teaching.value ? state.status.teach_mode : 'OFF')
    const library = usePrograms(bench, teaching)
    const { busy, points, currentProgram, selectedPoint, playback, markEdited, saveData } = library
    const deviceIdle = computed(() => visible.value && !state.serviceOffline && state.status.connected &&
      !state.status.active_task_id && !state.status.active && !state.status.queue && !activeFault(state.status) &&
      !bench.controls.value.paused && !bench.controls.value.pending &&
      (teaching.value || state.status.enabled))
    const canToggle = computed(() => deviceIdle.value && !busy.value && !bench.controlBusy.value)
    const canToggleTeaching = computed(() => canToggle.value && (teaching.value || Boolean(currentProgram.value)))
    const canOperate = computed(() => Boolean(teaching.value && canToggle.value && currentProgram.value))
    const canEdit = computed(() => canOperate.value && mode.value === 'EDIT')
    const canAdd = computed(() => canEdit.value && points.value.length < 1000)
    const toggleHint = computed(() => teaching.value ? '退出示教，保持当前位置并使能' :
      '请先连接、使能并回到 HOME，再进入编辑示教')
    const statusMessage = computed(() => {
      if (bench.controls.value.emergency) return '急停'
      if (state.status.active_task_id) return taskNames[state.task?.state] || '执行中'
      if (!currentProgram.value) return ''
      return `${currentProgram.value.dirty ? '未保存' : '已保存'} ${points.value.length} 个点位`
    })

    let pendingConfirm = false
    onActivated(() => { visible.value = true })
    onDeactivated(() => {
      visible.value = false
      if (pendingConfirm) bench.finishConfirm(false)
    })

    async function confirm(title, message, action) {
      const previous = mode.value
      const program = currentProgram.value
      const session = state.status.log_session_id
      pendingConfirm = true
      try {
        return await bench.confirm(title, message, action) &&
          canToggle.value && previous === mode.value && program === currentProgram.value &&
          session === state.status.log_session_id
      } finally {
        pendingConfirm = false
      }
    }

    async function toggleTeaching() {
      if (!canToggle.value) return
      if (teaching.value) {
        if (!await confirm('退出示教', '退出后机械臂将保持当前姿态并使能，请确认已扶稳。', '退出示教')) return
        return bench.perform(() => changeMode('OFF'), '已退出示教')
      }
      if (!currentProgram.value) return
      if (!await confirm('进入示教', '请确认机械臂已回到 HOME。进入编辑示教后保持使能，可手动编辑点位。', '进入示教')) return
      await bench.perform(async () => {
        const session = state.status.log_session_id
        const ready = await request('/teach/prepare', 'POST')
        if (!ready?.ready || !deviceIdle.value || teaching.value || session !== state.status.log_session_id) {
          throw new Error('设备状态已变化，请重新进入示教')
        }
        return changeMode('EDIT')
      }, '已进入编辑示教')
    }

    async function setMode(target) {
      if (!canOperate.value || target === mode.value) return
      if (target === 'DRAG') {
        if (!await confirm('拖动示教', '请确认设备已到 HOME、手爪空载并扶稳机械臂。确认后六轴和手爪将失能，拖动停稳时自动采点。', '已扶稳，开始拖动')) return
        return bench.perform(() => changeMode('DRAG'), '已进入拖动示教，停稳后自动采点')
      }
      if (!await confirm('编辑示教', '请先扶稳机械臂，切换后按当前姿态重新使能。', '进入编辑')) return
      return bench.perform(() => changeMode('EDIT'), '已切换至编辑示教')
    }

    function insertPoint(point, index) {
      points.value.splice(index, 0, point)
      selectedPoint.value = index
      markEdited()
      nextTick(() => {
        sheet.value?.querySelector('.is-selected')?.scrollIntoView({ block: 'nearest' })
      })
    }
    const captureHint = useCapture(bench, library, mode, canOperate, insertPoint)
    function addPoint() {
      if (canAdd.value) insertPoint(newPoint(), points.value.length)
    }
    function copyPoint(index) {
      if (!canAdd.value) return
      const source = points.value[index]
      insertPoint({ ...source, joints_deg: [...source.joints_deg] }, index + 1)
    }
    async function removePoint(index) {
      if (!canEdit.value || points.value.length <= 1) return
      const program = currentProgram.value
      if (!await bench.confirm('删除示教点位', `确认删除第 ${index + 1} 个点位？`, '删除', '我确认删除该示教点位')) return
      if (!visible.value || !canEdit.value || currentProgram.value !== program) return
      points.value.splice(index, 1)
      selectedPoint.value = Math.min(index, points.value.length - 1)
      playback.value.start_index = Math.min(playback.value.start_index, points.value.length - 1)
      markEdited()
    }

    // 退出示教会重新使能；保存期间如切页、急停或更换设备，必须中止后续动作。
    async function leaveForMotion(save) {
      const session = state.status.log_session_id
      const previous = mode.value
      const saved = save ? await saveData() : null
      if (!deviceIdle.value || !teaching.value || mode.value !== previous || session !== state.status.log_session_id) {
        throw new Error('设备或示教状态已变化，已取消后续操作')
      }
      const status = await changeMode('OFF')
      if (!deviceIdle.value || !movementAllowed(status) || session !== state.status.log_session_id) {
        throw new Error('退出示教后状态不可运动，已取消后续操作')
      }
      return saved
    }

    async function finishTeaching() {
      if (!canOperate.value) return
      if (!await confirm('结束并休息', '保存程序并退出示教后，将回到 REST、闭合手爪并失能。请确认运动区域已清空。', '结束并休息')) return
      await bench.perform(async () => {
        await leaveForMotion(true)
        if (state.status.simulation && state.health.runtime !== 'offline_preview') {
          throw new Error('已保存并退出示教，当前模拟后端不支持休息指令')
        }
        return request('/device/command', 'POST', { command: '!CLOSE', confirmed: true })
      }, '已保存并提交休息指令，请核对 REST 与失能反馈')
    }

    async function runProgram(point) {
      if (!canOperate.value || !points.value.length) return
      const options = { ...playback.value }
      if (!point && (!Number.isInteger(options.loops) || options.loops < 1 || options.loops > 999 ||
        !Number.isFinite(options.speed_scale) || options.speed_scale < 0.1 || options.speed_scale > 3)) {
        bench.log('循环次数请输入 1～999 的整数，倍率请输入 0.1～3', 'error')
        return
      }
      if (!await confirm(point ? '单点回放' : '程序回放',
        '将退出示教并使能后回放。请确认已松手、运动区域已清空；含手爪开度的点位需要先建立手爪参考。', '退出并回放')) return
      await bench.perform(async () => {
        const saved = await leaveForMotion(!point)
        return point ? request('/motion', 'POST', point)
          : request(`/programs/${saved.id}/run`, 'POST', options)
      }, '回放任务已提交')
    }

    watch(() => state.task?.state, value => {
      if (visible.value && taskNames[value]) bench.log(`任务状态：${taskNames[value]}`)
    })
    return {
      ...library, sheet, teaching, mode, canToggle, canToggleTeaching, canOperate, canEdit, canAdd, toggleHint,
      statusMessage, captureHint, jointLimits, handValue, changeHand,
      formatIndex: index => String(index + 1).padStart(2, '0'),
      toggleTeaching, setMode, addPoint, copyPoint, removePoint, finishTeaching, runProgram,
    }
  },
}
