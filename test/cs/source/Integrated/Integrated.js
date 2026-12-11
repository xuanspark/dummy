import { computed, defineComponent, nextTick, ref, watch } from 'vue'
import { useWorkbench } from '../useWorkbench.js'
import Icon from '../components/Icon.vue'
import BasicSettings from './BasicSettings/BasicSettings.vue'
import MotionControl from './MotionControl/MotionControl.vue'
import Teach from './Teach/Teach.vue'
import DeviceDiagnostics from './DeviceDiagnostics/DeviceDiagnostics.vue'
import BaudRate from './BaudRate/BaudRate.vue'
import { completeCommand, terminalDisplay } from '../terminalCommands.mjs'

export default defineComponent({
  components: { Icon, BasicSettings, MotionControl, Teach, DeviceDiagnostics, BaudRate },
  props: { edition: { type: String, default: 'local' }, version: { type: String, required: true } },
  setup(props) {
    const bench = useWorkbench(props.edition)
    const pages = [
      { key: 'settings', name: '基础控制', component: 'BasicSettings', icon: 'sliders' },
      { key: 'motion', name: '运动控制', component: 'MotionControl', icon: 'motion' },
      { key: 'teach', name: '示教控制', component: 'Teach', icon: 'teach' },
    ]
    const page = ref('settings')
    const current = computed(() => pages.find(item => item.key === page.value))
    const input = ref('')
    const terminal = ref(null)
    const filter = ref('all')
    const followOutput = ref(true)
    const suggestions = ref([])
    const history = []
    let historyIndex = 0
    const lines = computed(() => bench.state.logs
      .map(terminalDisplay)
      .filter(item => filter.value === 'all' || (filter.value === 'error' ? item.error : item.direction === filter.value)))
    watch(() => bench.state.logs.at(-1)?.id, async () => {
      await nextTick()
      if (followOutput.value) terminal.value?.scrollTo({ top: terminal.value.scrollHeight })
    })
    function submit() {
      const value = input.value.trim()
      if (!value) return
      suggestions.value = []
      history.push(value)
      historyIndex = history.length
      input.value = ''
      bench.command(value)
    }
    function recall(step) {
      suggestions.value = []
      historyIndex = Math.max(0, Math.min(history.length, historyIndex + step))
      input.value = history[historyIndex] || ''
    }
    function complete() {
      const result = completeCommand(input.value, bench.state.commands)
      input.value = result.value
      suggestions.value = result.matches.length > 1 ? result.matches : []
    }
    function trackScroll() {
      const view = terminal.value
      if (view) followOutput.value = view.scrollHeight - view.scrollTop - view.clientHeight < 24
    }
    async function toggleFollow() {
      followOutput.value = !followOutput.value
      await nextTick()
      if (followOutput.value) terminal.value?.scrollTo({ top: terminal.value.scrollHeight })
    }
    function choose(item) {
      input.value = item.example
      suggestions.value = []
    }
    return { bench, state: bench.state, connection: bench.connection, pages, page, current, input, terminal, filter, lines, submit, recall,
      followOutput, suggestions, complete, trackScroll, toggleFollow, choose }
  },
})
