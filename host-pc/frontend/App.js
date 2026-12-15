import { computed, defineComponent, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import BasicSettings from './views/BasicSettings/BasicSettings.vue'
import MotionControl from './views/MotionControl/MotionControl.vue'
import Teach from './views/Teach/Teach.vue'
import ControlToolbar from './components/ControlToolbar/ControlToolbar.vue'
import { request } from './api/client.js'
import { state, refresh, perform, logMessage } from './stores/workbench.js'
import RobotPreview from './RobotPreview/RobotPreview.vue'

export default defineComponent({
  name: 'App',
  components: { BasicSettings, MotionControl, Teach, ControlToolbar, RobotPreview },
  setup() {
    const connection = reactive({ endpoint: 'COM3', baudRate: '115200' })
    const terminalCommand = ref('')
    const terminalOutput = ref(null)
    const history = []
    let historyIndex = 0
    let timer

    const pages = [
      { key: 'settings', name: '基础信息配置', component: 'BasicSettings' },
      { key: 'motion', name: '运动控制', component: 'MotionControl' },
      { key: 'teach', name: '示教控制', component: 'Teach' },
    ]

    const currentPage = computed(() => pages.find((page) => page.key === state.page) || pages[0])

    const executeCommand = async (command) => {
      if (state.busy) return
      logMessage(`命令：${command}`, 'sent')
      return perform(async () => {
        if (command === '#CONNECT') {
          if (state.status.connected) return request('/device/disconnect')
          return request('/device/connect', 'POST', { port: connection.endpoint, baudrate: Number(connection.baudRate) })
        } else if (command === '!STOP' || command === '!PAUSE' || command === '!RESUME') {
          const activeTaskId = state.status.active_task_id
          if (!activeTaskId) throw new Error('当前没有可控制的模拟任务，未发送设备命令')
          return request(`/tasks/${activeTaskId}/control`, 'POST', {
            command: command === '!STOP' ? 'stop' : command === '!PAUSE' ? 'pause' : 'resume',
          })
        } else if (command === '!TEACH_ON' || command === '!TEACH_OFF') {
          await request('/teach/mode', 'POST', { enabled: command === '!TEACH_ON' })
          return { message: command === '!TEACH_ON' ? '已进入模拟示教' : '已退出模拟示教' }
        } else if (command === '#STATUS' || command === '#GETJPOS' || command === '#GETLPOS' || command === '#GETSPEED' || command === '#GETCMDMODE' || command === '#ONLINE') {
          if (!state.status.simulation) {
            const result = await request('/device/command', 'POST', { command, confirmed: true })
            logMessage(`设备回读：${(result.lines || []).join('\\n')}`)
            return { message: '设备查询完成，已更新实时状态' }
          }
          const status = await request('/status')
          logMessage(`模拟返回：${JSON.stringify(command === '#GETJPOS' ? status.joints_deg : status)}`)
          return { message: '模拟查询完成' }
        }
        if (!state.status.simulation) {
          const result = await request('/device/command', 'POST', { command, confirmed: true })
          logMessage(`设备回执：${(result.lines || []).join('\\n')}`)
          return { message: '设备命令已发送并完成回读' }
        }
        return { message: `命令预览：${command}；模拟设备未发送实机指令` }
      })
    }

    const submitTerminal = () => {
      const command = terminalCommand.value.trim()
      if (!command) return
      history.push(command)
      historyIndex = history.length
      terminalCommand.value = ''
      executeCommand(command)
    }
    const recall = (direction) => {
      historyIndex = Math.max(0, Math.min(history.length, historyIndex + direction))
      terminalCommand.value = history[historyIndex] || ''
    }
    watch(() => state.logs[state.logs.length - 1], async () => {
      await nextTick()
      if (terminalOutput.value) terminalOutput.value.scrollTop = terminalOutput.value.scrollHeight
    })
    watch(() => state.task?.state, () => {
      if (state.task) logMessage(`任务反馈：${state.task.progress?.message || state.task.state}`)
    })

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
      terminalCommand,
      terminalOutput,
      submitTerminal,
      recall,
      executeCommand,
      edition: import.meta.env.VITE_EDITION || '普通版',
    }
  },
})
