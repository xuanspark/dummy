import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import {
  api,
  type TeachConfig,
  type TeachHandAction,
  type TeachMode,
  type TeachPlayback,
  type TeachPoint,
  type TeachProgram,
  type TeachProgramSummary,
  type TeachSession,
  type WsMessage,
} from '@/api/client'
import { RobotWs } from '@/api/client'
import { useRobotStore } from './robot'

const STORAGE_KEY = 'dummy.teach.programs'

const defaultConfig: TeachConfig = {
  joint_limits: {
    J1: { min: -170, max: 170 },
    J2: { min: -75, max: 90 },
    J3: { min: 35, max: 180 },
    J4: { min: -180, max: 180 },
    J5: { min: -100, max: 100 },
    J6: { min: -180, max: 180 },
  },
  speed_min: 1,
  speed_max: 100,
  drag_default_speed: 5,
  edit_speed_limit: 5,
  record_interval_ms: 200,
  still_threshold_deg: 0.5,
}

function nowText() {
  return new Date().toISOString()
}

function emptyPoint(seq: number, joints = [0, 0, 90, 0, 0, 0]): TeachPoint {
  return {
    seq,
    j1: joints[0], j2: joints[1], j3: joints[2], j4: joints[3], j5: joints[4], j6: joints[5],
    hand_action: 'none', hand_percent: null, speed: 5, dwell_ms: 0, time_ms: 0, kind: 'edit', note: '',
  }
}

function makeDemoProgram(): TeachProgram {
  const created = nowText()
  return {
    id: 1,
    name: '示教程序 1',
    note: '模拟运行示例程序',
    created_at: created,
    updated_at: created,
    point_count: 2,
    points: [
      { ...emptyPoint(1), note: 'HOME 起点' },
      { ...emptyPoint(2, [20, 10, 80, 0, 15, 0]), hand_action: 'close', speed: 10, dwell_ms: 500, time_ms: 4300, note: '夹取位置' },
    ],
  }
}

export const useTeachStore = defineStore('teach', () => {
  const robot = useRobotStore()
  const config = ref<TeachConfig>({ ...defaultConfig, joint_limits: { ...defaultConfig.joint_limits } })
  const programs = ref<TeachProgramSummary[]>([])
  const currentProgram = ref<TeachProgram | null>(null)
  const session = ref<TeachSession>({ mode: 'idle', recording: false, connected: false, message: '' })
  const playback = ref<TeachPlayback>({ status: 'idle', current_seq: null, current_loop: 0, total_points: 0, elapsed_ms: 0, remaining_wait_ms: 0, error: '' })
  const liveJoints = ref<number[]>([0, 0, 90, 0, 0, 0])
  const draftJoints = ref<number[]>([0, 0, 90, 0, 0, 0])
  const draftHandAction = ref<TeachHandAction>('none')
  const draftHandPercent = ref(50)
  const draftSpeed = ref(5)
  const selectedSeqs = ref<number[]>([])
  const dirty = ref(false)
  const loading = ref(false)
  const lastError = ref('')
  let recordingTimer: ReturnType<typeof setInterval> | null = null
  let dragPollTimer: ReturnType<typeof setInterval> | null = null
  let playbackTimer: ReturnType<typeof setInterval> | null = null

  const points = computed(() => currentProgram.value?.points ?? [])
  const hasPointError = computed(() => points.value.some((point) => pointErrors(point).length > 0))
  const currentPoint = computed(() => points.value.find((point) => point.seq === playback.value.current_seq) ?? null)

  function pointErrors(point: TeachPoint): string[] {
    const values = [point.j1, point.j2, point.j3, point.j4, point.j5, point.j6]
    return values.flatMap((value, index) => {
      const limit = config.value.joint_limits[`J${index + 1}`]
      return limit && (value < limit.min || value > limit.max) ? [`J${index + 1} 超出 ${limit.min}～${limit.max}°`] : []
    }).concat(point.speed < config.value.speed_min || point.speed > config.value.speed_max ? [`速度必须为 ${config.value.speed_min}～${config.value.speed_max}`] : [])
  }

  function cloneProgram(program: TeachProgram): TeachProgram {
    return JSON.parse(JSON.stringify(program)) as TeachProgram
  }

  function refreshSummary() {
    programs.value = (currentProgram.value ? [currentProgram.value, ...programs.value.filter((item) => item.id !== currentProgram.value?.id)] : programs.value)
      .map((item) => ({ ...item, point_count: item.id === currentProgram.value?.id ? points.value.length : item.point_count }))
  }

  function setCurrent(program: TeachProgram) {
    currentProgram.value = cloneProgram(program)
    selectedSeqs.value = []
    dirty.value = false
    const first = currentProgram.value.points[0]
    if (first) {
      draftJoints.value = [first.j1, first.j2, first.j3, first.j4, first.j5, first.j6]
      draftSpeed.value = first.speed
      draftHandAction.value = first.hand_action
      draftHandPercent.value = first.hand_percent ?? 50
    }
  }

  async function load() {
    loading.value = true
    lastError.value = ''
    try {
      if (robot.dryRun) {
        const stored = localStorage.getItem(STORAGE_KEY)
        const localPrograms = stored ? JSON.parse(stored) as TeachProgram[] : [makeDemoProgram()]
        programs.value = localPrograms.map((item) => ({ id: item.id, name: item.name, point_count: item.points.length, updated_at: item.updated_at }))
        setCurrent(localPrograms[0])
        return
      }
      config.value = await api.teachConfig()
      programs.value = await api.teachPrograms()
      if (programs.value[0]) setCurrent(await api.teachProgram(programs.value[0].id))
    } catch (error) {
      lastError.value = (error as Error).message
    } finally {
      loading.value = false
    }
  }

  async function save() {
    if (!currentProgram.value) return
    if (hasPointError.value) throw new Error('存在超出限位或速度范围的点位，不能保存')
    currentProgram.value.points = currentProgram.value.points.map((point, index) => ({ ...point, seq: index + 1 }))
    currentProgram.value.point_count = currentProgram.value.points.length
    currentProgram.value.updated_at = nowText()
    if (robot.dryRun) {
      const all = programs.value.map((item) => item.id === currentProgram.value?.id ? currentProgram.value as TeachProgram : item)
      localStorage.setItem(STORAGE_KEY, JSON.stringify(all.map((item) => 'points' in item ? item : currentProgram.value)))
    } else {
      currentProgram.value = await api.saveTeachProgram(currentProgram.value.id, {
        name: currentProgram.value.name,
        note: currentProgram.value.note,
        points: currentProgram.value.points,
      })
    }
    dirty.value = false
    refreshSummary()
  }

  async function create(name = `示教程序 ${programs.value.length + 1}`) {
    const program = robot.dryRun
      ? { ...makeDemoProgram(), id: Math.max(0, ...programs.value.map((item) => item.id)) + 1, name, points: [], point_count: 0, created_at: nowText(), updated_at: nowText() }
      : await api.createTeachProgram(name)
    programs.value.push({ id: program.id, name: program.name, point_count: program.points.length, updated_at: program.updated_at })
    setCurrent(program)
  }

  async function removeCurrent() {
    if (!currentProgram.value) return
    const id = currentProgram.value.id
    if (!robot.dryRun) await api.deleteTeachProgram(id)
    programs.value = programs.value.filter((item) => item.id !== id)
    const next = programs.value[0]
    if (next) setCurrent(robot.dryRun ? (JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]') as TeachProgram[]).find((item) => item.id === next.id) ?? makeDemoProgram() : await api.teachProgram(next.id))
    else currentProgram.value = null
  }

  function updatePoint(index: number, patch: Partial<TeachPoint>) {
    if (!currentProgram.value) return
    Object.assign(currentProgram.value.points[index], patch)
    dirty.value = true
  }

  function appendPoint(point: TeachPoint) {
    if (!currentProgram.value) return
    currentProgram.value.points.push({ ...point, seq: currentProgram.value.points.length + 1 })
    dirty.value = true
    refreshSummary()
  }

  function deleteSelected() {
    if (!currentProgram.value || selectedSeqs.value.length === 0) return
    currentProgram.value.points = currentProgram.value.points.filter((point) => !selectedSeqs.value.includes(point.seq)).map((point, index) => ({ ...point, seq: index + 1 }))
    selectedSeqs.value = []
    dirty.value = true
    refreshSummary()
  }

  function duplicateSelected() {
    if (!currentProgram.value || selectedSeqs.value.length === 0) return
    const source = currentProgram.value.points.filter((point) => selectedSeqs.value.includes(point.seq)).map((point) => ({ ...point }))
    currentProgram.value.points.splice(Math.max(...selectedSeqs.value), 0, ...source)
    currentProgram.value.points = currentProgram.value.points.map((point, index) => ({ ...point, seq: index + 1 }))
    dirty.value = true
  }

  function moveSelected(offset: number) {
    if (!currentProgram.value || selectedSeqs.value.length !== 1) return
    const index = currentProgram.value.points.findIndex((point) => point.seq === selectedSeqs.value[0])
    const target = index + offset
    if (index < 0 || target < 0 || target >= currentProgram.value.points.length) return
    const list = currentProgram.value.points
    ;[list[index], list[target]] = [list[target], list[index]]
    currentProgram.value.points = list.map((point, itemIndex) => ({ ...point, seq: itemIndex + 1 }))
    selectedSeqs.value = [target + 1]
    dirty.value = true
  }

  function setSelectedSpeed(speed: number) {
    if (!currentProgram.value) return
    currentProgram.value.points.forEach((point) => { if (selectedSeqs.value.includes(point.seq)) point.speed = speed })
    dirty.value = true
  }

  async function enterEdit() {
    if (session.value.mode !== 'idle') throw new Error('请先结束当前示教模式')
    if (!robot.dryRun) session.value = await api.startTeachEdit()
    else session.value = { mode: 'edit', recording: false, connected: true, message: '编辑示教已开始，当前使用低速限制' }
  }

  async function exitEdit() {
    if (!robot.dryRun) session.value = await api.stopTeachEdit()
    else session.value = { mode: 'idle', recording: false, connected: true, message: '编辑示教已结束' }
  }

  async function moveEdit() {
    if (session.value.mode !== 'edit') return
    const next = [...draftJoints.value]
    liveJoints.value = next
    if (!robot.dryRun) await api.teachEditMove({ seq: 0, j1: next[0], j2: next[1], j3: next[2], j4: next[3], j5: next[4], j6: next[5], hand_action: draftHandAction.value, hand_percent: draftHandPercent.value, speed: draftSpeed.value, dwell_ms: 0 })
    else robot.pushLog(`→ &${next.join(',')},${Math.min(draftSpeed.value, config.value.edit_speed_limit)}    [模拟示教]`, 'tx')
  }

  async function jog(joint: number, step: number) {
    const index = joint - 1
    const next = [...draftJoints.value]
    next[index] += step
    const limit = config.value.joint_limits[`J${joint}`]
    if (limit && (next[index] < limit.min || next[index] > limit.max)) throw new Error(`J${joint} 超出 ${limit.min}～${limit.max}°`)
    draftJoints.value = next
    await moveEdit()
  }

  async function recordEdit() {
    if (session.value.mode !== 'edit') return
    if (!robot.dryRun) appendPoint(await api.teachEditRecord())
    else appendPoint({ ...emptyPoint(points.value.length + 1, liveJoints.value), speed: draftSpeed.value, hand_action: draftHandAction.value, hand_percent: draftHandPercent.value, kind: 'edit', note: '编辑记录' })
  }

  async function enterDrag() {
    if (session.value.mode !== 'idle') throw new Error('请先结束当前示教模式')
    if (!robot.dryRun) session.value = await api.startTeachDrag()
    else session.value = { mode: 'drag', recording: false, connected: false, message: '机械臂已失能，请扶住机械臂' }
    startDragPolling()
  }

  async function exitDrag() {
    stopRecording()
    stopDragPolling()
    if (!robot.dryRun) session.value = await api.stopTeachDrag()
    else session.value = { mode: 'idle', recording: false, connected: false, message: '拖动示教已结束' }
  }

  function startDragPolling() {
    stopDragPolling()
    dragPollTimer = setInterval(async () => {
      if (!robot.dryRun && robot.isConnected) {
        const value = await api.getJpos()
        liveJoints.value = [value.j1, value.j2, value.j3, value.j4, value.j5, value.j6]
      } else if (session.value.mode === 'drag' && session.value.recording) {
        liveJoints.value = liveJoints.value.map((value, index) => value + (index % 2 ? 0.15 : 0.1))
      }
    }, config.value.record_interval_ms)
  }

  function stopDragPolling() {
    if (dragPollTimer) clearInterval(dragPollTimer)
    dragPollTimer = null
  }

  async function recordDrag() {
    if (session.value.mode !== 'drag') return
    if (!robot.dryRun) appendPoint(await api.teachDragRecord())
    else appendPoint({ ...emptyPoint(points.value.length + 1, liveJoints.value), speed: config.value.drag_default_speed, kind: 'manual', note: '手动记录' })
  }

  async function toggleRecording() {
    if (session.value.recording) {
      stopRecording()
      if (!robot.dryRun) await api.teachDragRecordingStop()
      session.value.recording = false
      return
    }
    if (!robot.dryRun) await api.teachDragRecordingStart()
    session.value.recording = true
    if (robot.dryRun) {
      recordingTimer = setInterval(() => { void recordDrag() }, config.value.record_interval_ms)
    }
  }

  function stopRecording() {
    if (recordingTimer) clearInterval(recordingTimer)
    recordingTimer = null
    session.value.recording = false
  }

  async function startPlayback(options: { singleStep: boolean; loops: number; speedFactor: number; skipRecordedTime: boolean }) {
    if (!currentProgram.value || currentProgram.value.points.length === 0) throw new Error('当前程序没有点位')
    if (hasPointError.value) throw new Error('存在超限点位，不能回放')
    if (!robot.dryRun) {
      playback.value = await api.teachPlayStart({ program_id: currentProgram.value.id, start_seq: selectedSeqs.value[0], single_step: options.singleStep, loops: options.loops, speed_factor: options.speedFactor, skip_recorded_time: options.skipRecordedTime })
      return
    }
    stopPlaybackTimer()
    playback.value = { status: 'running', current_seq: selectedSeqs.value[0] ?? 1, current_loop: 1, total_points: points.value.length, elapsed_ms: 0, remaining_wait_ms: 0, error: '' }
    if (!options.singleStep) {
      playbackTimer = setInterval(() => {
        const current = playback.value.current_seq ?? 1
        if (current >= points.value.length) {
          playback.value.status = 'completed'
          playback.value.current_seq = null
          stopPlaybackTimer()
        } else playback.value.current_seq = current + 1
      }, 900 / Math.max(options.speedFactor, 0.1))
    } else playback.value.status = 'waiting_step'
  }

  async function stepPlayback() {
    if (!robot.dryRun) playback.value = await api.teachPlayStep()
    else {
      const current = playback.value.current_seq ?? 0
      if (current >= points.value.length) playback.value.status = 'completed'
      else {
        playback.value.current_seq = current + 1
        playback.value.status = playback.value.current_seq >= points.value.length ? 'completed' : 'waiting_step'
      }
    }
  }

  async function pausePlayback() {
    if (!robot.dryRun) playback.value = await api.teachPlayPause()
    else playback.value.status = 'paused'
    stopPlaybackTimer()
  }

  async function resumePlayback() {
    if (!robot.dryRun) playback.value = await api.teachPlayResume()
    else playback.value.status = 'running'
  }

  async function stopPlayback() {
    if (!robot.dryRun) playback.value = await api.teachPlayStop()
    else playback.value.status = 'stopped'
    stopPlaybackTimer()
  }

  function stopPlaybackTimer() {
    if (playbackTimer) clearInterval(playbackTimer)
    playbackTimer = null
  }

  function applyWsMessage(message: WsMessage) {
    if (message.type === 'teach_session') session.value = { ...session.value, mode: message.mode, recording: message.recording, message: message.message ?? session.value.message }
    if (message.type === 'teach_jpos') liveJoints.value = [message.j1, message.j2, message.j3, message.j4, message.j5, message.j6]
    if (message.type === 'teach_point') appendPoint(message.point)
    if (message.type === 'teach_play') playback.value = message.playback
  }

  const ws = new RobotWs()
  ws.on(applyWsMessage)
  ws.connect()

  return {
    config, programs, currentProgram, points, session, playback, liveJoints, draftJoints, draftHandAction, draftHandPercent, draftSpeed,
    selectedSeqs, dirty, loading, lastError, hasPointError, currentPoint, pointErrors,
    load, save, create, removeCurrent, updatePoint, appendPoint, deleteSelected, duplicateSelected, moveSelected, setSelectedSpeed,
    enterEdit, exitEdit, moveEdit, jog, recordEdit, enterDrag, exitDrag, recordDrag, toggleRecording, stopRecording,
    startPlayback, stepPlayback, pausePlayback, resumePlayback, stopPlayback,
  }
})
