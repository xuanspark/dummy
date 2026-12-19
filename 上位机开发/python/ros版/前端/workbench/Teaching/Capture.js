import { ref, watch } from 'vue'
import { jointLimits, newPoint, request } from '../api.js'

function checkSample(sample, previous) {
  const validJoints = Array.isArray(sample?.joints_deg) && sample.joints_deg.length === 6 &&
    sample.joints_deg.every((value, index) => Number.isFinite(value) &&
      value >= jointLimits[index][0] && value <= jointLimits[index][1])
  if (!validJoints || sample.teach_mode !== 'DRAG' || sample.hand_valid !== true ||
      !Number.isFinite(sample.hand_percent) || sample.hand_percent < 0 || sample.hand_percent > 100) {
    throw new Error('拖动示教反馈无效，请检查关节和手爪')
  }
  if (!Number.isSafeInteger(sample.sample_seq) || !Number.isSafeInteger(sample.sample_ms) ||
      sample.sample_seq < 0 || sample.sample_ms < 0 || (previous &&
      (sample.sample_seq <= previous.sample_seq || sample.sample_ms <= previous.sample_ms))) {
    throw new Error('示教反馈未更新')
  }
}

function moved(from, to, threshold) {
  return from.joints_deg.some((value, index) => Math.abs(value - to.joints_deg[index]) > threshold) ||
    Math.abs(from.hand_percent - to.hand_percent) > threshold
}

export function useCapture(bench, library, mode, canOperate, insertPoint) {
  const hint = ref('')
  watch(() => mode.value === 'DRAG' && canOperate.value && !bench.dialog.value
    ? library.currentProgram.value : null, (program, _, onCleanup) => {
    hint.value = '自动采点已暂停'
    if (!program) return
    let stopped = false
    let timer
    onCleanup(() => {
      stopped = true
      clearTimeout(timer)
    })

    async function capture() {
      hint.value = '正在读取拖动示教起点'
      const { record_interval_ms: interval, still_threshold_deg: threshold } = await request('/settings')
      if (!Number.isInteger(interval) || interval < 50 || interval > 10000 ||
          !Number.isFinite(threshold) || threshold < 0.01 || threshold > 10) {
        throw new Error('示教采样设置无效')
      }
      let origin
      let candidate
      let previous
      let stableCount = 0
      // 首帧仅作基准。离开基准后连续三帧停稳才记一点，静止时不重复写入。
      while (!stopped) {
        if (program.points.length >= 1000) throw new Error('程序点位已达 1000 个')
        const sample = await request('/teach/point')
        if (stopped) return
        checkSample(sample, previous)
        previous = sample
        origin ??= sample
        if (!moved(origin, sample, threshold)) {
          candidate = null
          hint.value = '拖动后停稳自动采点'
        } else if (!candidate || moved(candidate, sample, threshold)) {
          candidate = sample
          stableCount = 1
          hint.value = '等待停稳'
        } else if (++stableCount >= 3) {
          insertPoint({
            ...newPoint(), kind: 'manual', joints_deg: [...sample.joints_deg],
            hand_action: 'percent', hand_percent: sample.hand_percent,
          }, program.points.length)
          origin = sample
          candidate = null
          hint.value = '已记录当前点位'
        }
        await new Promise(resolve => { timer = setTimeout(resolve, interval) })
      }
    }

    capture().catch(error => {
      if (stopped) return
      hint.value = '自动采点已停止，请查看终端'
      bench.log(`自动采点已停止：${error.message}`, 'error')
    })
  }, { immediate: true, flush: 'sync' })
  return hint
}
