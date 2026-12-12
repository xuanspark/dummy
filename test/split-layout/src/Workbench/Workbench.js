import { computed, watch } from 'vue'
import { robotStateName, controlState } from '../../../cs/source/controls.mjs'
import { terminalDisplay } from '../../../cs/source/terminalCommands.mjs'
import Live from '../Live/Live.vue'
import { useFeedback } from '../Live/Live.js'
import Workbench from '../../../cs/source/Integrated/Integrated.js'
import RobotPreview from '../RobotPreview/RobotPreview.vue'
import MotionControl from '../MotionControl/MotionControl.vue'
import TeachPanel from '../TeachPanel/TeachPanel.vue'
import { useTeachPreview } from '../TeachPanel/TeachPreview.js'
import DeviceDiagnostics from '../BoardDiagnostics/BoardDiagnostics.vue'

// 复用离线版交互，所有测试版布局状态只保存在本窗口。
export default {
  ...Workbench,
  components: {
    ...Workbench.components,
    DeviceDiagnostics,
    RobotPreview,
    MotionControl,
    Live,
    TeachPanel,
  },
  setup(props, context) {
    const view = Workbench.setup(props, context)
    const { bench } = view
    // 仅在离线动作播放期间提高刷新频率，模型、读数及滑条使用同一帧。
    watch(() => bench.state.status.active && bench.state.status.state === 'NORMAL',
      (running, previous, onCleanup) => {
        if (!running) return
        const timer = setInterval(bench.refresh, 33)
        onCleanup(() => clearInterval(timer))
      })
    // 仅在独立测试板的内存模拟环境中继续，状态未知时取消操作。
    watch(bench.dialog, dialog => {
      if (dialog) bench.finishConfirm(bench.state.status?.simulation === true)
    })
    const feedback = useFeedback()
    // 首个有效实测帧接管显示。断流仍保留实测姿态，不回放模拟动作。
    const live = computed(() => feedback.actual.value !== null)
    const dual = !document.body.classList.contains('board-two')
    if (dual && location.hash === '#teach') view.page.value = 'teach'
    const teachingPage = computed(() => dual && !live.value && view.page.value === 'teach')
    const { model, previewPoint } = useTeachPreview(bench, teachingPage)
    const status = computed(() => live.value ? feedback.status.value : bench.state.status)
    const state = computed(() => live.value ? { status: status.value, statusChannel: 'readonly' } : bench.state)
    const connection = computed(() => live.value ? {
      port: status.value.port || '', baudrate: status.value.baudrate, ports: [],
    } : bench.connection)
    // 保持组件实例和视角不变。实机数据不写回模拟器。
    const panel = {
      ...bench,
      get state() { return state.value },
      ready: computed(() => !live.value && bench.ready.value),
      controls: computed(() => live.value ? controlState(status.value) : bench.controls.value),
      robotName: computed(() => live.value ? robotStateName(status.value) : bench.robotName.value),
    }
    const lines = computed(() => {
      if (!live.value) return view.lines.value
      const filter = view.filter.value
      return feedback.rows.value.map(terminalDisplay).filter(row =>
        filter === 'all' || (filter === 'error' ? row.error : row.direction === filter))
    })
    watch(() => lines.value.at(-1)?.id, () => {
      if (view.followOutput.value) view.terminal.value?.scrollTo({ top: view.terminal.value.scrollHeight })
    }, { flush: 'post' })
    return { ...view, bench: panel, offline: bench, dual, teachingPage, state, connection, live, lines, clearLive: feedback.log.clear,
      actual: feedback.actual, interval: feedback.interval, preview: feedback.bench, model, previewPoint }
  },
}
