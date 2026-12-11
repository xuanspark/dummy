import { ref } from 'vue'
import Workbench from '../../../cs/source/Integrated/Integrated.js'
import MonitorPanel from '../MonitorPanel/MonitorPanel.vue'

// 复用离线版交互，所有测试版布局状态只保存在本窗口。
export default {
  ...Workbench,
  components: { ...Workbench.components, MonitorPanel },
  setup(props, context) {
    const state = Workbench.setup(props, context)
    const stage = ref(null)
    const controlWidth = ref(720)
    const resizing = ref(false)

    function setControlWidth(width) {
      const available = stage.value?.clientWidth || 1000
      controlWidth.value = Math.round(Math.max(540, Math.min(900, available - 210, width)))
    }

    function beginResize(event) {
      if (event.button !== 0) return
      resizing.value = true
      event.currentTarget.setPointerCapture(event.pointerId)
    }

    function moveResize(event) {
      if (!resizing.value || !stage.value) return
      setControlWidth(stage.value.getBoundingClientRect().right - event.clientX)
    }

    function endResize() { resizing.value = false }
    function resizeBy(step) { setControlWidth(controlWidth.value + step) }

    return { ...state, stage, controlWidth, resizing, beginResize, moveResize, endResize, resizeBy }
  },
}
