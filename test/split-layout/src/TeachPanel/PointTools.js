import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { newPoint, request } from '../../runtime/api.js'

export function usePointTools(view, bench) {
  const { program, programs, selected, options, dirty } = view
  const locked = computed(() => {
    const { busy, status } = bench.state
    return Boolean(busy || status.active || status.active_task_id || status.teaching)
  })
  const readOnly = computed(() => locked.value || view.mode.value !== 'edit')
  const menu = ref(null)
  const dialog = ref(null)
  const pending = ref(null)
  const dragging = ref(null)
  const previous = []
  const next = []

  // 保存行引用，撤销排序时保留随后手动输入的角度。
  function snapshot() {
    return { rows: program.points.slice(), selection: selected.value, start: options.start_index }
  }
  function edit(action, index, target) {
    menu.value = null
    const rows = program.points
    if (readOnly.value || (action !== 'add' && !rows[index])) return
    if (action === 'move' && (!rows[target] || index === target)) return
    if (rows.length >= 1000 && !['delete', 'clear', 'move'].includes(action)) return
    previous.push(snapshot())
    if (previous.length > 50) previous.shift()
    next.length = 0
    const start = rows[options.start_index]
    const current = rows[selected.value]
    if (action === 'clear') rows.splice(0)
    else if (action === 'delete') rows.splice(index, 1)
    else if (action === 'move') {
      rows.splice(target, 0, rows.splice(index, 1)[0])
      selected.value = target
    } else {
      const point = action === 'copy' ? { ...rows[index], joints_deg: [...rows[index].joints_deg] } : newPoint()
      const opening = bench.state.status.hand_percent
      if (action !== 'copy' && Number.isFinite(opening) && opening >= 0 && opening <= 100) {
        point.hand_action = 'percent'
        point.hand_percent = opening
      }
      const at = action === 'add' ? rows.length : index + Number(action !== 'before')
      rows.splice(at, 0, point)
      selected.value = at
    }
    function follow(row, fallback) {
      const position = rows.indexOf(row)
      return position >= 0 ? position : Math.max(0, Math.min(fallback, rows.length - 1))
    }
    options.start_index = options.start_index === 0 ? 0 : follow(start, options.start_index)
    if (action === 'delete' || action === 'clear') selected.value = follow(current, selected.value)
    dirty.value = true
  }
  function key(event) {
    if (event.key === 'Escape') menu.value = null
    if (!bench.visible || readOnly.value || !event.ctrlKey || event.altKey ||
        event.target.closest?.('input, textarea, [contenteditable]') || document.querySelector('dialog[open]')) return
    const code = event.key.toLowerCase()
    if (code !== 'z' && code !== 'y') return
    const [from, to] = code === 'y' || event.shiftKey ? [next, previous] : [previous, next]
    if (!from.length) return
    event.preventDefault()
    menu.value = null
    to.push(snapshot())
    const { rows, selection, start } = from.pop()
    program.points.splice(0, program.points.length, ...rows)
    selected.value = selection
    options.start_index = start
    dirty.value = true
  }
  function showMenu(event, index) {
    if (readOnly.value) return
    selected.value = index
    menu.value = { index, left: Math.max(0, Math.min(event.clientX, innerWidth - 160)) + 'px',
      top: Math.max(0, Math.min(event.clientY, innerHeight - 170)) + 'px' }
  }
  function dismiss() { menu.value = null }
  function ask(item) {
    dismiss()
    if (locked.value || (!item && readOnly.value)) return
    pending.value = item || null
    bench.openDialog(dialog.value)
  }
  async function confirmRemoval() {
    dialog.value.close()
    if (locked.value || !bench.visible) return
    const item = pending.value
    if (!item) return edit('clear', 0)
    const list = await bench.perform(() => request('/programs/' + item.id, 'DELETE',
      { expected_revision: item.revision }), '程序已删除')
    if (!list) return
    programs.value = list
    if (program.id !== item.id) return
    dirty.value = false
    program.recording = null
    if (list.length) await view.select(list[0])
    else await view.create()
  }
  watch(() => program.points, () => {
    previous.length = next.length = 0
    dismiss()
  }, { flush: 'sync' })
  watch(() => [bench.visible, readOnly.value], () => {
    dismiss()
    dragging.value = null
    if (!bench.visible || locked.value) dialog.value?.close()
  })
  onMounted(() => {
    window.addEventListener('keydown', key)
    window.addEventListener('pointerdown', dismiss)
    window.addEventListener('scroll', dismiss, true)
  })
  onUnmounted(() => {
    window.removeEventListener('keydown', key)
    window.removeEventListener('pointerdown', dismiss)
    window.removeEventListener('scroll', dismiss, true)
  })
  return { locked, readOnly, edit, dragging, showMenu, menu, ask, dialog, pending, confirmRemoval }
}
