import { computed, watch } from 'vue'
import { robotStateName, controlState } from '../../../cs/source/controls.mjs'
import { terminalDisplay } from '../../../cs/source/terminalCommands.mjs'
import Live from '../Live/Live.vue'
import { useFeedback } from '../Live/Live.js'
import Workbench from '../../../cs/source/Integrated/Integrated.js'
import RobotPreview from '../RobotPreview/RobotPreview.vue'
import MotionControl from '../MotionControl/MotionControl.vue'
import TeachPanel from '../TeachPanel/TeachPanel.vue'
import { useDraftPose } from '../TeachPanel/DraftPose.js'
import { previewStatus } from '../TeachPanel/TeachPreview.js'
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
    // 离线运动按模拟器的实际进度刷新，不在预览层重复计算轨迹。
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
    const { live } = feedback
    const dual = !document.body.classList.contains('board-two')
    if (dual && location.hash === '#teach') view.page.value = 'teach'
    const teachingPage = computed(() => dual && view.page.value === 'teach')
    const { draft, preview } = useDraftPose(bench, computed(() => teachingPage.value && !live.value))
    const previewState = computed(() => previewStatus(
      live.value, feedback.status.value, bench.state.status, draft.value,
    ))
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
      actual: feedback.actual, interval: feedback.interval, previewState, preview }
  },
}
