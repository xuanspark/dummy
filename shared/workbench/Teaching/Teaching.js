import { computed, nextTick, onActivated, onDeactivated, ref, watch } from 'vue'
import { jointLimits, newPoint, request, taskNames } from '../api.js'
import { sameDevice } from '../commandPolicy.mjs'
import { activeFault, movementAllowed } from '../diagnostics.mjs'
import { usePrograms } from './Programs.js'
import { useCapture } from './Capture.js'

const terminalTaskStates = new Set(['succeeded', 'failed', 'stopped', 'canceled', 'interrupted'])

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

async function changeMode(bench, mode) {
  const before = bench.state.status
  const enabled = mode !== 'OFF'
  const result = await request('/teach/mode', 'POST', {
    enabled, mode, supported_by_operator: mode === 'DRAG',
  })
  if (!result?.connected || result.teaching !== enabled ||
      result.teach_mode !== mode || result.enabled !== (mode !== 'DRAG')) {
    throw new Error('未收到匹配的示教状态，请核对设备反馈')
  }
  // 推送可能晚于退出回包，先回读再解锁，避免按旧的拖动状态重启采集。
  if (before.teach_mode === 'DRAG' && mode !== 'DRAG' && bench.state.status.teach_mode === 'DRAG') {
    await bench.refreshDeviceStatus()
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
    const library = usePrograms(bench)
    const { busy, points, currentProgram, selectedPoint, playback, markEdited, saveData } = library
    const playbackTaskId = ref(null)
    const playbackTaskMode = ref(null)
    const deviceIdle = computed(() => visible.value && !state.serviceOffline && state.status.connected &&
      !state.status.active_task_id && !state.status.active && !state.status.queue && !activeFault(state.status) &&
      !bench.controls.value.paused && !bench.controls.value.pending &&
      (teaching.value || state.status.enabled))
    const canToggle = computed(() => deviceIdle.value && !busy.value && !bench.controlBusy.value)
    const canToggleTeaching = computed(() => canToggle.value && (teaching.value || Boolean(currentProgram.value)))
    const canSwitchMode = computed(() => teaching.value && canToggle.value && Boolean(currentProgram.value))
    const canRun = computed(() => canToggle.value && Boolean(currentProgram.value) &&
      (teaching.value || movementAllowed(state.status)))
    const canEdit = computed(() => visible.value && bench.ready.value && !busy.value &&
      !state.status.active && !state.status.active_task_id && !state.status.queue &&
      mode.value !== 'DRAG' && Boolean(currentProgram.value))
    const canAdd = computed(() => canEdit.value && points.value.length < 1000)
    const toggleHint = computed(() => teaching.value ? '退出示教，保持当前位置并使能' :
      '请先连接、使能并回到 HOME，再进入编辑示教')
    const statusMessage = computed(() => {
      if (bench.controls.value.emergency) return '急停'
      const task = state.task
      const activeTask = task?.id === state.status.active_task_id ? task : null
      if (state.status.active_task_id && !terminalTaskStates.has(activeTask?.state)) {
        return taskNames[activeTask?.state] || '执行中'
      }
      if (!currentProgram.value) return ''
      return `${currentProgram.value.dirty ? '未保存' : '已保存'} ${points.value.length} 个点位`
    })

    function resetPlaybackPosition() {
      selectedPoint.value = 0
      if (playback.value) playback.value.start_index = 0
    }

    function syncPlaybackPosition(task) {
      if (!playbackTaskId.value || task?.id !== playbackTaskId.value ||
        terminalTaskStates.has(task?.state)) return
      const pointIndex = task?.progress?.point_index
      if (Number.isInteger(pointIndex) && pointIndex >= 0 && pointIndex < points.value.length) {
        selectedPoint.value = pointIndex
      }
    }

    function handlePlaybackTask(task) {
      if (!playbackTaskId.value || task?.id !== playbackTaskId.value) return
      if (task.state === 'succeeded') {
        if (playbackTaskMode.value === 'program') resetPlaybackPosition()
        playbackTaskId.value = null
        playbackTaskMode.value = null
        return
      }
      if (terminalTaskStates.has(task.state)) {
        playbackTaskId.value = null
        playbackTaskMode.value = null
        return
      }
      if (playbackTaskMode.value !== 'program') return
      syncPlaybackPosition(task)
    }

    let pendingConfirm = false
    onActivated(() => { visible.value = true })
    onDeactivated(() => {
      visible.value = false
      if (pendingConfirm) bench.finishConfirm(false)
    })

    async function confirm(title, message, action, command = false) {
      const previous = mode.value
      const program = currentProgram.value
      const session = state.status.log_session_id
      pendingConfirm = true
      try {
        const showDialog = title === '拖动示教'
        const accepted = command
          ? await bench.confirmCommand(title, message, action)
          : await bench.confirm(title, message, action, undefined, true, { showDialog })
        return accepted &&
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
        return bench.perform(() => changeMode(bench, 'OFF'))
      }
      if (!currentProgram.value) return
      if (!await confirm('进入示教', '请确认机械臂已回到 HOME。进入编辑示教后保持使能，可手动编辑点位。', '进入示教')) return
      await bench.perform(async () => {
        const session = state.status.log_session_id
        const ready = await request('/teach/prepare', 'POST')
        if (!ready?.ready || !deviceIdle.value || teaching.value || session !== state.status.log_session_id) {
          throw new Error('设备状态已变化，请重新进入示教')
        }
        return changeMode(bench, 'EDIT')
      }, '已进入编辑示教')
    }

    async function setMode(target) {
      if (!canSwitchMode.value || target === mode.value) return
      if (target === 'DRAG') {
        if (!await confirm('拖动示教', '请确认设备已到 HOME、手爪空载并扶稳机械臂。确认后六轴和手爪将失能，拖动停稳时自动采点。', '已扶稳，开始拖动')) return
      return bench.perform(() => changeMode(bench, 'DRAG'))
      }
      if (!await confirm('编辑示教', '请先扶稳机械臂，切换后按当前姿态重新使能。', '进入编辑')) return
      return bench.perform(() => changeMode(bench, 'EDIT'))
    }

    function insertPoint(point, index) {
      points.value.splice(index, 0, point)
      selectedPoint.value = index
      markEdited()
      nextTick(() => {
        sheet.value?.querySelector('.is-selected')?.scrollIntoView({ block: 'nearest' })
      })
    }
    const captureHint = useCapture(bench, library, mode, canSwitchMode, insertPoint)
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
      if (!await bench.confirm('删除示教点位', `确认删除第 ${index + 1} 个点位？`, '删除', '我确认删除该示教点位', false)) return
      if (!visible.value || !canEdit.value || currentProgram.value !== program) return
      points.value.splice(index, 1)
      selectedPoint.value = Math.min(index, points.value.length - 1)
      playback.value.start_index = Math.min(playback.value.start_index, points.value.length - 1)
      markEdited()
    }

    // 已退出时只回读，不重复退出或使能。保存期间切页、急停或更换设备均中止。
    async function prepareMotion(save) {
      const before = state.status
      const previous = mode.value
      const saved = save ? await saveData() : null
      if (!deviceIdle.value || mode.value !== previous || !sameDevice(before, state.status)) {
        throw new Error('设备或示教状态已变化，已取消后续操作')
      }
      const status = previous === 'OFF' ? await request('/status') : await changeMode(bench, 'OFF')
      if (!movementAllowed(status) || !sameDevice(before, status) ||
          !sameDevice(before, state.status) || (previous === 'OFF' && !movementAllowed(state.status))) {
        throw new Error('设备状态不可运动，已取消后续操作')
      }
      return saved
    }

    async function finishTeaching() {
      if (!canRun.value) return
      const action = teaching.value ? '保存程序并退出示教' : '保存程序'
      if (!await confirm('结束并休息', action + '后，将回到 REST、闭合手爪并失能。请确认运动区域已清空。', '结束并休息', true)) return
      const result = await bench.perform(async () => {
        await prepareMotion(true)
        if (state.status.simulation && state.health.runtime !== 'offline_preview') {
          throw new Error('已保存程序，当前模拟后端不支持休息指令')
        }
        return request('/device/command', 'POST', { command: '!CLOSE', confirmed: true })
      })
      if (result !== null && result !== undefined) bench.markCommandConfirmed()
    }

    async function runProgram(point) {
      if (!canRun.value || !points.value.length) return
      const options = {
        loops: playback.value.loops,
        start_index: playback.value.start_index,
        program_speed: Number(playback.value.program_speed ?? 0),
      }
      if ((!point && (!Number.isInteger(options.loops) || options.loops < 1 || options.loops > 999)) ||
        !Number.isFinite(options.program_speed) || options.program_speed < 0 || options.program_speed > 100) {
        bench.log('循环次数请输入 1～999 的整数，整体程序速度请输入 0～100', 'error')
        return
      }
      const action = teaching.value ? '将退出示教并使能后回放。' : ''
      if (!await confirm(point ? '单点回放' : '程序回放',
        action + '请确认已松手，机械臂和手爪运动区域已清空。', teaching.value ? '退出并回放' : '开始回放', true)) return
      const result = await bench.perform(async () => {
        const saved = await prepareMotion(!point)
        if (!point && Number.isInteger(options.start_index)) selectedPoint.value = options.start_index
        const runPoint = point ? {
          ...point,
          speed: options.program_speed > 0 ? options.program_speed : point.speed,
          dwell_ms: 0,
        } : null
        return point ? request('/motion', 'POST', runPoint)
          : request(`/programs/${saved.id}/run`, 'POST', options)
      })
      if (result?.task_id) {
        playbackTaskId.value = result.task_id
        playbackTaskMode.value = point ? 'point' : 'program'
        handlePlaybackTask(state.task)
      }
      if (result !== null && result !== undefined) bench.markCommandConfirmed()
    }

    watch(() => [state.task?.id, state.task?.state, state.task?.progress?.point_index], () => {
      handlePlaybackTask(state.task)
    })
    return {
      ...library, sheet, teaching, mode, canToggle, canToggleTeaching, canSwitchMode, canRun, canEdit, canAdd, toggleHint,
      statusMessage, captureHint, jointLimits, handValue, changeHand,
      formatIndex: index => String(index + 1).padStart(2, '0'),
      toggleTeaching, setMode, addPoint, copyPoint, removePoint, finishTeaching, runProgram,
    }
  },
}
