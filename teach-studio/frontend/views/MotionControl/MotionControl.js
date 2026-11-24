import { defineComponent, reactive } from 'vue'
import { request } from '../../api/client.js'
import { state, stateNames, perform, control } from '../../stores/workbench.js'

export default defineComponent({
  name: 'MotionControl',
  setup() {
    const target = reactive({
      joints_deg: [0, 0, 90, 0, 0, 0],
      hand_action: 'none', hand_percent: 50, speed: 5, dwell_ms: 0,
    })
    const readCurrent = () => {
      if (state.status.connected && state.status.joints_deg) target.joints_deg = [...state.status.joints_deg]
    }
    const move = () => perform(() => request('/motion', 'POST', target), '运动任务已提交')
    return { state, stateNames, target, readCurrent, move, control }
  },
})
