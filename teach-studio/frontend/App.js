import { defineComponent, onMounted, onUnmounted } from 'vue'
import BasicSettings from './views/BasicSettings/BasicSettings.vue'
import MotionControl from './views/MotionControl/MotionControl.vue'
import Teach from './views/Teach/Teach.vue'
import { state, stateNames, refresh, control } from './stores/workbench.js'
import RobotPreview from './RobotPreview/RobotPreview.vue'

export default defineComponent({
  name: 'App',
  components: { BasicSettings, MotionControl, Teach, RobotPreview },
  setup() {
    let timer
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
    }
  },
})
