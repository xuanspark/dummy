import { computed, ref, watch } from 'vue'
import Diagnostics from '../../../cs/source/Integrated/DeviceDiagnostics/DeviceDiagnostics.js'

export default {
  ...Diagnostics,
  setup(props) {
    const { nodes, status, fault, operation } = Diagnostics.setup(props)
    const controls = props.bench.controls
    const hidden = ref([])
    const messages = computed(() => {
      const items = []
      const problem = fault.value
      if (problem && problem.key !== 'stale') {
        const age = status.value.fault_detail?.age_ms
        items.push({
          ...problem, error: true,
          detail: problem.detail + (age ? ` 故障反馈年龄 ${age} ms` : ''),
        })
      }
      const { pending, paused } = controls.value
      if (pending || paused) {
        items.push({
          key: pending ? 'pending' : 'paused',
          title: props.bench.robotName.value,
          detail: pending ? '等待设备确认已暂停，暂不可继续运行' : '继续运行需单独确认，当前不是急停状态',
        })
      }
      const task = operation.value
      if (task?.state === 'waiting') {
        items.push({
          key: `waiting:${task.id ?? task.command}`,
          title: '等待设备终态',
          detail: `${task.command} · ${Number(task.elapsed_s || 0).toFixed(1)} 秒，以设备反馈为准`,
        })
      }
      const { error, notice } = props.bench.state
      if (error || notice) {
        items.push({
          key: 'feedback', error: Boolean(error),
          title: error ? '操作异常' : '操作提示', detail: error || notice,
        })
      }
      return items
    })
    // 同一状态刷新时保持收起，恢复后再次发生则重新弹出。
    watch(messages, items => {
      if (hidden.value.length) {
        hidden.value = hidden.value.filter(key => items.some(item => item.key === key))
      }
    })
    function dismiss(key) {
      if (key === 'feedback') {
        const state = props.bench.state
        if (state.error) state.error = ''
        else state.notice = ''
      } else {
        hidden.value.push(key)
      }
    }
    function reopen() {
      hidden.value = []
    }
    return { nodes, messages, hidden, dismiss, reopen }
  },
}
