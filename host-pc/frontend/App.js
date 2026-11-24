import { computed, defineComponent, onMounted, onUnmounted, reactive, ref } from 'vue'
import BasicSettings from './views/BasicSettings/BasicSettings.vue'
import MotionControl from './views/MotionControl/MotionControl.vue'
import Teach from './views/Teach/Teach.vue'
import ControlToolbar from './components/ControlToolbar/ControlToolbar.vue'
import { request } from './api/client.js'
import { state, refresh, control } from './stores/workbench.js'

export default defineComponent({
  name: 'App',
  components: { BasicSettings, MotionControl, Teach, ControlToolbar },
  setup() {
    const connection = reactive({ endpoint: 'COM3', baudRate: '115200' })
    const terminalLines = ref(['普通版工作台已准备就绪。'])
    let timer

    const pages = [
      { key: 'settings', name: '基础信息配置' },
      { key: 'motion', name: '运动控制' },
      { key: 'teach', name: '示教控制' },
    ]

    const currentPage = computed(() => pages.find((page) => page.key === state.page) || pages[0])

    const appendTerminal = (message) => {
      terminalLines.value = [...terminalLines.value.slice(-39), `${new Date().toLocaleTimeString()}  ${message}`]
    }

    const executeCommand = async (command) => {
      appendTerminal(`发送：${command}`)
      try {
        if (command === '!STOP' || command === '!PAUSE' || command === '!RESUME') {
          const activeTaskId = state.status.active_task_id
          if (activeTaskId) {
            await control(command === '!STOP' ? 'stop' : command === '!PAUSE' ? 'pause' : 'resume')
          }
        } else if (command === '!TEACH_ON' || command === '!TEACH_OFF') {
          await request('/teach/mode', 'POST', { enabled: command === '!TEACH_ON' })
          await refresh()
        } else if (command === '#STATUS' || command === '#GETJPOS' || command === '#GETLPOS') {
          const status = await request('/status')
          appendTerminal(`返回：${JSON.stringify(status)}`)
        }
        appendTerminal(`完成：${command}`)
      } catch (error) {
        appendTerminal(`错误：${error.message}`)
      }
    }

    onMounted(() => {
      refresh()
      timer = setInterval(refresh, 500)
    })
    onUnmounted(() => clearInterval(timer))

    return {
      state,
      pages,
      currentPage,
      connection,
      terminalLines,
      executeCommand,
      edition: import.meta.env.VITE_EDITION || '普通版',
    }
  },
})
