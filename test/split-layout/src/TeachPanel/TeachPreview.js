import { computed, onScopeDispose, shallowRef, watch } from 'vue'
import { jointLimits, handLimits } from '../../runtime/api.js'

const ranges = [...jointLimits, handLimits]

export function useTeachPreview(bench, visible) {
  const feedback = computed(() => bench.state.status)
  const draft = shallowRef(null)
  const allowed = computed(() => {
    const state = feedback.value
    return visible.value && state.simulation && state.connected && state.state === 'NORMAL' &&
      !state.teaching && !state.active && !state.active_task_id
  })
  let frame, destination
  function clear() {
    cancelAnimationFrame(frame)
    destination = null
    draft.value = null
  }
  watch(allowed, enabled => { if (!enabled) clear() })
  onScopeDispose(clear)

  function previewPoint(rows, index) {
    if (!allowed.value || !rows?.[index]) return clear()
    const state = feedback.value
    // 空白手爪继承程序前序目标，0 是有效闭合值。
    let hand = state.hand_percent
    for (let i = index; i >= 0; i--) {
      const row = rows[i]
      if (row.hand_action === 'none' || !row.hand_action) continue
      hand = row.hand_action === 'open' ? 100 : row.hand_action === 'close' ? 0 : row.hand_percent
      break
    }
    const target = [...rows[index].joints_deg, hand]
    if (target.length !== 7 || target.some((v, i) =>
      !Number.isFinite(v) || v < ranges[i][0] || v > ranges[i][1])) {
      cancelAnimationFrame(frame)
      destination = null
      draft.value = { ...(draft.value ?? state), previewLabel: '输入无效 · 预览保持' }
      return
    }
    const label = '编辑预览 · 第 ' + (index + 1) + ' 点'
    if (destination?.label === label && target.every((v, i) => v === destination.target[i])) return
    cancelAnimationFrame(frame)
    destination = { target, label }
    const source = draft.value ?? state
    const start = [...source.joints_deg, source.hand_percent]
    const begin = performance.now()
    // 仅编辑草稿做短过渡，按绝对角度插值，拖动及回放直接使用反馈。
    function draw(now) {
      if (!allowed.value) return clear()
      const t = Math.min(1, Math.max(0, (now - begin) / 240))
      const pose = t === 1 ? target : start.map((v, i) => v + (target[i] - v) * t * t * (3 - 2 * t))
      draft.value = { simulation: true, joints_deg: pose.slice(0, 6), hand_percent: pose[6], previewLabel: label }
      if (t < 1) frame = requestAnimationFrame(draw)
    }
    draw(begin)
  }
  const status = computed(() => {
    if (allowed.value && draft.value) return draft.value
    const state = feedback.value
    if (!visible.value || !state.simulation) return state
    if (state.teaching) return { ...state, previewLabel: '拖动示教 · 模拟' }
    if (state.active) return { ...state, previewLabel: state.state === 'PAUSED' ? '模拟暂停' : '模拟执行' }
    return state
  })
  return { model: { state: { get status() { return status.value } } }, previewPoint }
}
