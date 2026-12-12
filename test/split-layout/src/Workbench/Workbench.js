import { watch } from 'vue'
import Workbench from '../../../cs/source/Integrated/Integrated.js'
import RobotPreview from '../RobotPreview/RobotPreview.vue'
import MotionControl from '../MotionControl/MotionControl.vue'

// 复用离线版交互，所有测试版布局状态只保存在本窗口。
export default {
  ...Workbench,
  components: {
    ...Workbench.components,
    RobotPreview,
    MotionControl,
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
    const second = document.body.classList.contains('board-two')
    const liveUrl = second ? '../live/index.html?board=2' : './live/index.html'
    return { ...view, liveUrl }
  },
}
