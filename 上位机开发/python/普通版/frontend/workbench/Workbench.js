import { computed, defineComponent, onMounted, onUnmounted, ref } from 'vue'
import { useWorkbench } from './useWorkbench.js'
import { activeFault, nodeStates } from './diagnostics.mjs'
import ConnectionToolbar from './ConnectionToolbar/ConnectionToolbar.vue'
import MotionCommandLayout from './MotionCommandLayout/MotionCommandLayout.vue'
import JointSliderPanel from './JointSliderPanel/JointSliderPanel.vue'
import Teaching from './Teaching/Teaching.vue'
import TerminalPanel from './TerminalPanel/TerminalPanel.vue'

export default defineComponent({
  components: { ConnectionToolbar, MotionCommandLayout, JointSliderPanel, Teaching, TerminalPanel },
  props: {
    edition: { type: String, required: true },
    version: { type: String, required: true },
    backendName: { type: String, default: '' },
  },
  setup(props) {
    const bench = useWorkbench(props.edition, props.backendName)
    const state = bench.state
    const activePage = ref('motion')
    const pages = { motion: '运动控制', teaching: '示教控制' }
    const nodes = computed(() => nodeStates(state.status))
    const fault = computed(() => activeFault(state.status))
    const nodeLabel = computed(() => {
      if (state.serviceOffline) return '服务离线'
      if (fault.value) return '异常'
      if (state.status.simulation) return '模拟'
      const online = nodes.value.filter(node => node.state === 'online').length
      return online ? online + '/7 在线' : '未采集'
    })
    function stop() {
      bench.finishConfirm(false)
      bench.control('stop')
    }
    const desktop = ref(false)
    function detectWindow() {
      desktop.value = Boolean(window.t3Window || window.pywebview?.api?.close)
    }
    function windowAction(action) {
      if (window.t3Window) window.t3Window(action)
      else window.pywebview?.api?.[action]?.()
    }
    onMounted(() => {
      detectWindow()
      window.addEventListener('pywebviewready', detectWindow)
    })
    onUnmounted(() => window.removeEventListener('pywebviewready', detectWindow))
    return { bench, state, activePage, pages, nodes, fault, nodeLabel, stop, desktop, windowAction }
  },
})
