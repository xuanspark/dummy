import { computed, ref } from 'vue'
import TeachView from './TeachEditor.vue'
import { jointLimits, handLimits, request, dragAxis } from '../../runtime/api.js'

// 复用原有表格。保存后恢复回放起点，避免载入保存结果时将起点重置为首行。
const Teach = {
  ...TeachView,
  setup(props) {
    const view = TeachView.setup(props)
    const canEnter = computed(() => props.bench.ready.value &&
      props.bench.state.status.simulation === true && !props.bench.state.status.teaching)
    async function enter() {
      if (!canEnter.value) return
      await props.bench.perform(() => request('/teach/mode', 'POST', { enabled: true }))
      if (props.bench.state.status.teaching) view.mode.value = 'drag'
    }
    async function save() {
      const start = view.options.start_index
      const saved = await view.save()
      if (saved) view.options.start_index = start
      return saved
    }
    async function run(point) {
      if (!props.bench.canMove.value) return
      if (point) return view.run(point)
      const options = { ...view.options }
      if ((view.dirty.value || !view.program.id) && !await save()) return
      return props.bench.perform(() => request(
        '/programs/' + view.program.id + '/run', 'POST', options,
      ), '已开始模拟回放')
    }
    return { ...view, canEnter, enter, save, run }
  },
}

export default {
  components: { Teach },
  props: { bench: { type: Object, required: true } },
  setup({ bench }) {
    const axis = ref(0)
    const status = computed(() => bench.state.status)
    const limits = computed(() => jointLimits[axis.value] ?? handLimits)
    const value = computed(() => axis.value === 6
      ? status.value.hand_percent : status.value.joints_deg[axis.value])
    const blocked = computed(() => bench.state.busy || status.value.state !== 'NORMAL' ||
      status.value.active || !status.value.connected)
    const editor = {
      ...bench,
      ready: computed(() => bench.ready.value && !blocked.value),
      controls: computed(() => ({
        ...bench.controls.value,
        canStop: Boolean(status.value.active_task_id),
      })),
      // 模拟动作可直接执行，覆盖未保存的草稿仍需明确确认。
      confirm(title, message) {
        if (message.includes('尚未保存')) return window.confirm(message)
        return bench.confirm(title, message)
      },
    }
    function drag(event) {
      dragAxis(axis.value, event.target.valueAsNumber)
      bench.refresh()
    }
    function leave() {
      return bench.perform(() => request('/teach/mode', 'POST', { enabled: false }), '已结束模拟采点')
    }
    return { axis, status, limits, value, blocked, editor, drag, leave }
  },
}
