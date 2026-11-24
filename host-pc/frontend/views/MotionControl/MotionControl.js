import { computed, defineComponent, reactive, ref } from 'vue'
import { request } from '../../api/client.js'
import { state, stateNames, perform, logMessage } from '../../stores/workbench.js'
import { defaultConfig } from '../../data/teachDefaults.js'

export default defineComponent({
  name: 'MotionControl',
  props: { executeCommand: { type: Function, required: true } },
  setup(props) {
    const jointLimits = Object.values(defaultConfig.jointLimits)
    const commandMode = ref(1)
    const handPercent = ref(50)
    const canMove = computed(() => !state.busy && state.status.connected && !state.status.teaching && !state.status.active_task_id)
    const commands = [
      { label: '启动机械臂', command: '!START' },
      { label: '关闭机械臂', command: '!CLOSE' },
      { label: '工作姿态', command: '!HOME' },
      { label: '回零点姿态', command: '!RESET' },
      { label: '使能手爪', command: '!HD_EN' },
      { label: '失能手爪', command: '!HD_DIS' },
    ]
    const target = reactive({
      joints_deg: [0, 0, 90, 0, 0, 0],
      hand_action: 'none', hand_percent: 50, speed: 5, dwell_ms: 0,
    })
    const readCurrent = () => {
      if (state.status.connected && state.status.joints_deg) target.joints_deg = [...state.status.joints_deg]
    }
    const move = (index) => {
      if (!canMove.value) return
      return perform(async () => {
        const joints = index === undefined ? [...target.joints_deg] : [...(await request('/status')).joints_deg]
        if (index !== undefined) joints[index] = target.joints_deg[index]
        logMessage(`模拟运动：>${joints.join(',')},${target.speed}`, 'sent')
        return request('/motion', 'POST', { ...target, joints_deg: joints })
      }, '模拟运动任务已提交')
    }
    const setHand = () => {
      if (typeof handPercent.value !== 'number' || handPercent.value < 0 || handPercent.value > 100) {
        state.error = '手爪开度必须为 0～100 的数值'
        return
      }
      return props.executeCommand(`!HD_POS ${handPercent.value}`)
    }
    return { state, stateNames, target, readCurrent, move, commands, commandMode, handPercent, jointLimits, canMove, setHand }
  },
})
