import { nextTick, onUnmounted, ref, watch } from 'vue'
import { home, readStatus, request } from '../../runtime/api.js'
import { createTrajectory } from '../../runtime/Trajectory.js'

export function useRecorder(view, bench) {
  const phase = ref('idle')
  const period = ref(200)
  const elapsed = ref(0)
  const count = ref(0)
  const sheet = ref(null)
  let timer, trace, since, offset

  function pause() {
    clearInterval(timer)
    phase.value = 'paused'
  }
  function sample() {
    if (phase.value !== 'running') return
    try {
      const time = offset + performance.now() - since
      trace.sample(readStatus(), time)
      elapsed.value = Math.round(time)
      count.value = trace.raw.length
      const rows = view.program.points
      if (rows.length < trace.points.length) {
        rows.push({ ...trace.points.at(-1) })
        view.selected.value = rows.length - 1
        nextTick(() => {
          if (sheet.value) sheet.value.scrollTop = sheet.value.scrollHeight
        })
      } else rows.at(-1).dwell_ms = trace.points.at(-1).dwell_ms
      view.dirty.value = true
      if (rows.length >= 1000 || count.value >= 10000) {
        pause()
        bench.state.notice = '达到录制上限，请停止录制并保存'
      }
    } catch (error) {
      pause()
      bench.state.error = error.message
    }
  }
  function resume() {
    if (!bench.visible || !bench.state.status.teaching || count.value >= 10000 ||
        view.program.points.length >= 1000) return
    offset = elapsed.value
    since = performance.now()
    phase.value = 'running'
    timer = setInterval(sample, period.value)
    sample()
  }
  function toggle() {
    if (phase.value === 'paused') return resume()
    sample()
    pause()
  }
  async function start() {
    if (!bench.visible || phase.value !== 'idle') return
    const result = await bench.perform(async () => {
      const state = readStatus()
      if (!state.teaching || home.some((v, i) => Math.abs(v - state.joints_deg[i]) > 0.5)) {
        throw new Error('请回到 HOME 后再开始录制')
      }
      trace = createTrajectory(period.value, state)
      trace.sample(state, 0)
      const fresh = view.program.points.length > 0
      if (fresh && view.dirty.value) throw new Error('请退出示教并保存当前草稿')
      const program = await request(fresh || !view.program.id ? '/programs' : '/programs/' + view.program.id,
        fresh || !view.program.id ? 'POST' : 'PUT', {
          name: fresh ? '拖动示教 ' + new Date().toLocaleTimeString() : view.program.name,
          note: fresh ? '' : view.program.note, points: [], expected_revision: view.program.revision,
        })
      Object.assign(view.program, program)
      view.programs.value = await request('/programs')
      view.options.start_index = 0
      return program
    }, '已开始录制七通道轨迹')
    if (!result) return
    count.value = 1
    elapsed.value = 0
    view.program.points.push({ ...trace.points[0] })
    view.selected.value = 0
    view.dirty.value = true
    resume()
  }
  async function stop() {
    if (phase.value === 'idle' || bench.state.busy) return false
    sample()
    pause()
    if (!count.value) {
      phase.value = 'idle'
      return false
    }
    const saved = await bench.perform(async () => {
      const result = await request('/programs/' + view.program.id + '/trajectory', 'POST', {
        expected_revision: view.program.revision, points: trace.points, raw: trace.raw, period: trace.period,
      })
      Object.assign(view.program, result)
      view.dirty.value = false
      view.programs.value = await request('/programs')
      return result
    }, '轨迹已保存，请扶稳后确认切换编辑示教')
    if (saved) phase.value = 'idle'
    return Boolean(saved)
  }
  watch(() => bench.visible, visible => {
    if (!visible && phase.value === 'running') pause()
  })
  onUnmounted(() => clearInterval(timer))
  return { phase, period, count, elapsed, sheet, start, toggle, stop }
}
