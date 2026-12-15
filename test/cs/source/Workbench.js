import { computed, defineComponent, nextTick, ref, watch } from 'vue'
import { useWorkbench } from './useWorkbench.js'
import { createCommandHistory } from './terminalCommands.mjs'
import Icon from './components/Icon.vue'
import BasicSettings from './views/BasicSettings/BasicSettings.vue'
import MotionControl from './views/MotionControl/MotionControl.vue'
import Teach from './views/Teach/Teach.vue'

export default defineComponent({
  components: { Icon, BasicSettings, MotionControl, Teach },
  props: { edition: { type: String, default: 'local' }, version: { type: String, required: true } },
  setup(props) {
    const bench = useWorkbench(props.edition)
    const page = ref('settings')
    const terminal = ref(null)
    const input = ref('')
    const filter = ref('all')
    const commandHistory = createCommandHistory()
    const pages = [
      { key: 'settings', name: '基础配置', detail: '设备维护与参数管理', component: 'BasicSettings', icon: 'sliders' },
      { key: 'motion', name: '运动控制', detail: '六轴运动与末端控制', component: 'MotionControl', icon: 'motion' },
      { key: 'teach', name: '示教编程', detail: '记录、编辑与回放', component: 'Teach', icon: 'teach' },
    ]
    const current = computed(() => pages.find(item => item.key === page.value))
    const lines = computed(() => bench.state.logs.filter(row => filter.value === 'all' || row.direction === filter.value))
    watch(() => bench.state.logs.at(-1)?.id, async () => {
      await nextTick()
      terminal.value?.scrollTo({ top: terminal.value.scrollHeight })
    })
    function submit() {
      const value = input.value.trim()
      if (!value) return
      commandHistory.push(value)
      input.value = ''
      bench.command(value)
    }
    function recall(direction) {
      input.value = commandHistory.recall(direction, input.value)
    }
    return { bench, state: bench.state, connection: bench.connection, page, current, pages, terminal, input, lines, filter, submit, recall }
  },
})
