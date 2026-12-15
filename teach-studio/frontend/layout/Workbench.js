import { computed, defineComponent, nextTick, ref, watch } from 'vue'
import { useWorkbench } from '../../../shared/workbench/useWorkbench.js'
import { completeCommand, createCommandHistory, terminalDisplay } from '../../../shared/workbench/terminalCommands.mjs'
import Icon from '../../../shared/workbench/components/Icon.vue'
import BasicSettings from '../../../shared/workbench/Integrated/BasicSettings/BasicSettings.vue'
import MotionControl from '../../../shared/workbench/Integrated/MotionControl/MotionControl.vue'
import DeviceDiagnostics from '../../../shared/workbench/Integrated/DeviceDiagnostics/DeviceDiagnostics.vue'
import BaudRate from '../../../shared/workbench/Integrated/BaudRate/BaudRate.vue'
import Teach from '../../../shared/workbench/views/Teach/Teach.vue'
import RobotPreview from '../RobotPreview/RobotPreview.vue'

export default defineComponent({
  name: 'RosSplitWorkbench',
  components: { Icon, BasicSettings, MotionControl, DeviceDiagnostics, BaudRate, Teach, RobotPreview },
  props: { edition: { type: String, default: 'ros2' }, version: { type: String, required: true } },
  setup(props) {
    const bench = useWorkbench(props.edition)
    const pages = [
      { key: 'settings', name: '运动控制', icon: 'motion' },
      { key: 'teach', name: '示教编程', icon: 'teach' },
    ]
    const page = ref('settings')
    const teachingPage = computed(() => page.value === 'teach')
    const current = computed(() => pages.find(item => item.key === page.value))
    const input = ref('')
    const terminal = ref(null)
    const filter = ref('all')
    const followOutput = ref(true)
    const suggestions = ref([])
    const commandHistory = createCommandHistory()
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
      commandHistory.push(value)
      input.value = ''
      bench.command(value)
    }

    function recall(step) {
      suggestions.value = []
      input.value = commandHistory.recall(step, input.value)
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

    return {
      bench, state: bench.state, connection: bench.connection, pages, page, current, teachingPage,
      input, terminal, filter, lines, submit, recall, followOutput, suggestions, complete,
      trackScroll, toggleFollow, choose,
    }
  },
})
