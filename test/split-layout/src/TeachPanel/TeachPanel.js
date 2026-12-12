import { computed, ref, watch } from 'vue'
import TeachView from './TeachEditor.vue'
import { usePointTools } from './PointTools.js'
import DeleteButton from './DeleteButton.vue'
import { handFields } from './DraftPose.js'
import { jointLimits, handLimits, request, dragAxis } from '../../runtime/api.js'

// 复用原有表格。保存后恢复回放起点，避免载入保存结果时将起点重置为首行。
const Teach = {
  ...TeachView,
  components: { ...TeachView.components, DeleteButton },
  setup(props) {
    const view = TeachView.setup(props)
    function selectRow(index) {
      view.selected.value = index
    }
    const openings = computed(() => handFields(view.program.points, props.bench.state.status.hand_percent))
    const originDialog = ref(null)
    const supportDialog = ref(null)
    const editing = ref(false)
    const hasOrigin = computed(() => Boolean(view.program.id && view.program.recording?.origin))
    const canPreview = computed(() => editing.value && hasOrigin.value && !view.dirty.value &&
      view.program.recording.count > 0 && view.mode.value === 'edit')
    watch(() => view.program.id, () => { editing.value = false })
    watch(() => props.bench.visible, visible => {
      if (!visible) originDialog.value?.close()
      if (!visible) supportDialog.value?.close()
    })
    watch(() => props.bench.state.status.teaching, (active, previous) => {
      if (previous && !active) {
        view.mode.value = 'edit'
      }
    })
    const canEnter = computed(() => props.bench.ready.value &&
      props.bench.state.status.simulation === true && !props.bench.state.status.teaching)
    async function enter() {
      if (!canEnter.value) return
      const result = await props.bench.perform(() => request('/teach/prepare', 'POST'))
      if (result?.ready && props.bench.visible && canEnter.value) props.bench.openDialog(supportDialog.value)
    }
    async function startDrag() {
      if (!supportDialog.value?.open) return
      supportDialog.value.close()
      if (!props.bench.visible || !canEnter.value) return
      await props.bench.perform(() => request('/teach/mode', 'POST', {
        enabled: true, supported_by_operator: true,
      }))
      if (props.bench.state.status.teaching) {
        editing.value = false
        view.mode.value = 'drag'
      }
    }
    async function record() {
      const count = view.program.points.length
      await view.record()
      if (view.program.points.length > count) editing.value = true
    }
    async function save() {
      const start = view.options.start_index
      const saved = await view.save()
      if (saved) view.options.start_index = start
      return saved
    }
    function run(point, index) {
      if (!props.bench.visible || !props.bench.canMove.value) return
      if (point) {
        const bench = props.bench
        if (bench.state.status.simulation !== true || bench.state.status.teaching) return
        const target = { ...point, joints_deg: [...point.joints_deg] }
        return bench.perform(() => request('/motion', 'POST', {
          ...target, point_number: index + 1, speed_scale: view.options.speed_scale,
        }))
      }
      if (hasOrigin.value) return props.bench.openDialog(originDialog.value)
      return play(false)
    }
    async function play(returnOrigin, reverse = false) {
      originDialog.value?.close()
      if (!props.bench.visible || !props.bench.canMove.value || (reverse && !canPreview.value)) return
      const options = { ...view.options, return_origin: returnOrigin }
      if ((view.dirty.value || !view.program.id) && !await save()) return
      if (!props.bench.visible || !props.bench.canMove.value) return
      const action = reverse ? 'preview-reverse' : 'run'
      const result = await props.bench.perform(() => request(
        '/programs/' + view.program.id + '/' + action, 'POST', options,
      ), reverse ? '本次采点反向试放至 P0' : '按程序顺序回放')
      if (result && !reverse) editing.value = false
    }
    async function finish() {
      await view.finish()
      if (!props.bench.state.status.teaching) editing.value = false
    }
    return { ...view, ...usePointTools(view, props.bench), selectRow, openings, canEnter, enter, record,
      finish, save, run, play, originDialog, canPreview, supportDialog, startDrag }
  },
}

export default {
  components: { Teach },
  props: { bench: { type: Object, required: true }, visible: Boolean },
  setup(props) {
    const { bench } = props
    const draftDialog = ref(null)
    const draftQuestion = ref(null)
    function openDialog(dialog) {
      bench.state.notice = ''
      dialog.showModal()
    }
    function resolveDraft() {
      draftQuestion.value?.resolve(draftDialog.value.returnValue === 'continue' && props.visible)
      draftQuestion.value = null
    }
    watch(() => props.visible, visible => {
      if (!visible) draftDialog.value?.close('cancel')
    })
    const axis = ref(0)
    const status = computed(() => bench.state.status)
    const limits = computed(() => jointLimits[axis.value] ?? handLimits)
    const value = computed(() => axis.value === 6
      ? status.value.hand_percent : status.value.joints_deg[axis.value])
    const blocked = computed(() => bench.state.busy || status.value.state !== 'NORMAL' ||
      status.value.active || !status.value.connected)
    const editor = {
      ...bench,
      openDialog,
      get visible() { return props.visible },
      ready: computed(() => bench.ready.value && !blocked.value),
      controls: computed(() => ({
        ...bench.controls.value,
        canStop: Boolean(status.value.active_task_id),
      })),
      // 模拟动作可直接执行，覆盖未保存的草稿仍需明确确认。
      confirm(title, message) {
        if (!message.includes('尚未保存')) return bench.confirm(title, message)
        if (!props.visible || draftQuestion.value) return false
        return new Promise(resolve => {
          draftQuestion.value = { title, message, resolve }
          draftDialog.value.returnValue = 'cancel'
          openDialog(draftDialog.value)
        })
      },
    }
    function chooseAxis({ target }) {
      if (target.selectedIndex < 0) target.selectedIndex = axis.value
      else axis.value = target.selectedIndex
    }
    function drag(event) {
      dragAxis(axis.value, event.target.valueAsNumber)
      bench.refresh()
    }
    function leave() {
      return bench.perform(() => request('/teach/mode', 'POST', { enabled: false }), '已结束模拟采点')
    }
    return { axis, status, limits, value, blocked, editor, chooseAxis, drag, leave,
      draftDialog, draftQuestion, resolveDraft }
  },
}
