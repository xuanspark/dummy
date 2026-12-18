import { computed, ref, watch } from 'vue'
import TeachView from '../../../../test/cs/source/Integrated/Teach/Teach.js'
import { usePointTools } from './PointTools.js'
import { useRecorder } from './Recorder.js'
import DeleteButton from './DeleteButton.vue'
import { handFields } from './DraftPose.js'
import { jointLimits, handLimits, request, dragAxis, readStatus, home } from '../../runtime/api.js'

// 复用原有表格。保存后恢复回放起点，避免载入保存结果时将起点重置为首行。
export const teachingEditor = {
  ...TeachView,
  components: { ...TeachView.components, DeleteButton },
  setup(props) {
    const view = TeachView.setup(props)
    const bench = props.bench
    const recorder = useRecorder(view, bench)
    const releaseDialog = ref(null)
    const nextMode = ref('EDIT')
    const preparing = ref(false)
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
      if (!visible) releaseDialog.value?.close()
    })
    watch(() => props.bench.state.status.teaching, (active, previous) => {
      if (previous && !active) {
        view.mode.value = 'edit'
      }
    })
    const canEnter = computed(() => !preparing.value && props.bench.ready.value &&
      props.bench.state.status.simulation === true && !props.bench.state.status.teaching)
    async function enter(target = 'DRAG') {
      if (!canEnter.value || !bench.visible) return
      if (view.dirty.value && !await save()) return
      preparing.value = true
      try {
        const result = await bench.perform(async () => {
          const state = readStatus()
          if (state.requires_review || state.fault !== 'none' || state.command_mode === 4) throw new Error('当前不可准备示教')
          if (state.teach_mode === 'EDIT') await request('/teach/mode', 'POST', { enabled: false })
          const steps = state.enabled ? [] : ['!START']
          if (!state.enabled || !state.homed || home.some((v, i) => state.joints_deg[i] !== v)) steps.push('!HOME')
          for (const command of steps) {
            if (!bench.visible) return
            await request('/device/command', 'POST', { command })
            await bench.refresh()
            while (readStatus().active) {
              if (!bench.visible || readStatus().state !== 'NORMAL') return
              await new Promise(resolve => setTimeout(resolve, 50))
            }
          }
          if (!bench.visible) return
          const ready = await request('/teach/prepare', 'POST')
          if (target === 'EDIT') return request('/teach/mode', 'POST', { enabled: true, mode: target })
          return ready
        })
        if (result?.ready && bench.visible) bench.openDialog(supportDialog.value)
      } finally {
        preparing.value = false
      }
    }
    async function startDrag() {
      if (!supportDialog.value?.open) return
      supportDialog.value.close()
      if (!props.bench.visible || !canEnter.value) return
      await props.bench.perform(() => request('/teach/mode', 'POST', {
        enabled: true, mode: 'DRAG', supported_by_operator: true,
      }))
      if (props.bench.state.status.teaching) {
        editing.value = false
        view.mode.value = 'drag'
      }
    }
    function changeMode(target) {
      if (!bench.visible || !bench.ready.value || recorder.phase.value !== 'idle') return
      if (!bench.state.status.teaching && target === 'EDIT') return enter(target)
      nextMode.value = target
      if (bench.state.status.teaching) return bench.openDialog(releaseDialog.value)
      return release()
    }
    async function release() {
      releaseDialog.value?.close()
      if (!bench.visible || !bench.ready.value) return
      const enabled = nextMode.value === 'EDIT'
      const result = await bench.perform(() => request('/teach/mode', 'POST', {
        enabled, mode: nextMode.value,
      }), enabled ? '已同步当前位置，进入编辑示教' : '已退出示教，保持当前姿态')
      if (result) editing.value = enabled && hasOrigin.value
    }
    async function stopRecording() {
      if (await recorder.stop()) changeMode('EDIT')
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
      if (bench.state.status.teach_mode === 'EDIT') await changeMode('OFF')
      if (bench.state.status.teach_mode !== 'OFF') return
      await view.finish()
      if (!props.bench.state.status.teaching) editing.value = false
    }
    return { ...view, ...usePointTools(view, props.bench), ...recorder, selectRow, openings, canEnter, enter,
      changeMode, releaseDialog, nextMode, release, stopRecording, preparing,
      finish, save, run, play, originDialog, canPreview, supportDialog, startDrag }
  },
}

export const teachingPanel = {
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
    return { axis, status, limits, value, blocked, editor, chooseAxis, drag,
      draftDialog, draftQuestion, resolveDraft }
  },
}
