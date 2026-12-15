import { defineComponent, onMounted, onUnmounted, reactive } from 'vue'
import BasicSettings from './views/BasicSettings/BasicSettings.vue'
import MotionControl from './views/MotionControl/MotionControl.vue'
import Teach from './views/Teach/Teach.vue'
import { state, stateNames, refresh, control } from './stores/workbench.js'
import RobotPreview from './RobotPreview/RobotPreview.vue'
import ControlToolbar from './components/ControlToolbar/ControlToolbar.vue'

export default defineComponent({
  name: 'App',
  components: { BasicSettings, MotionControl, Teach, RobotPreview, ControlToolbar },
  setup() {
    let timer
    const connection = reactive({ endpoint: 'COM3', baudRate: '115200' })
    const executeCommand = async (command) => {
      if (command === '#CONNECT') {
        return state.status.connected
          ? request('/device/disconnect', 'POST')
          : request('/device/connect', 'POST', { port: connection.endpoint, baudrate: Number(connection.baudRate) })
      }
      return request('/device/command', 'POST', { command, confirmed: true })
    }
    onMounted(() => {
      refresh()
      timer = setInterval(refresh, 500)
    })
    onUnmounted(() => clearInterval(timer))
    return {
      state,
      stateNames,
      control,
      edition: import.meta.env.VITE_EDITION || 'ROS 2 论文版',
      pages: [
        { key: 'settings', name: '基础设置', number: '01' },
        { key: 'motion', name: '运动控制', number: '02' },
        { key: 'teach', name: '示教', number: '03' },
      ],
      connection,
      executeCommand,
    }
  },
})
