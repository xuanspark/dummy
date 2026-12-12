import { computed, onScopeDispose, shallowRef, watch } from 'vue'
import { jointLimits, handLimits } from '../../runtime/api.js'
import { pointPose } from './TeachPreview.js'

const ranges = [...jointLimits, handLimits]

// 仅用户主动选择或输入的点位产生草稿，绝不写入设备或模拟器状态。
export function useDraftPose(bench, visible) {
  const draft = shallowRef(null)
  const allowed = computed(() => {
    const s = bench.state.status
    return visible.value && s.simulation === true && s.connected && s.state === 'NORMAL' &&
      !s.teaching && !s.active && !s.active_task_id
  })
  let frame
  function clear() {
    cancelAnimationFrame(frame)
    draft.value = null
  }
  watch(allowed, ok => { if (!ok) clear() }, { flush: 'sync' })
  onScopeDispose(clear)

  function preview(rows, index) {
    if (!rows || !allowed.value) return clear()
    const source = draft.value ?? bench.state.status
    const target = pointPose(rows, index, bench.state.status.hand_percent, ranges)
    cancelAnimationFrame(frame)
    if (!target) {
      draft.value = { ...source, previewLabel: '输入无效 · 保持姿态' }
      return
    }
    const start = [...source.joints_deg, source.hand_percent]
    const begin = performance.now()
    function draw(now) {
      if (!allowed.value) return clear()
      const t = Math.min(1, Math.max(0, (now - begin) / 240))
      const pose = t === 1 ? target : start.map((v, i) => v + (target[i] - v) * t * t * (3 - 2 * t))
      draft.value = { simulation: true, joints_deg: pose.slice(0, 6), hand_percent: pose[6],
        previewLabel: '模拟编辑 · 第 ' + (index + 1) + ' 点' }
      if (t < 1) frame = requestAnimationFrame(draw)
    }
    draw(begin)
  }
  return { draft, preview }
}
