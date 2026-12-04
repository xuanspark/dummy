import { computed, defineComponent, reactive, ref } from 'vue'
import Icon from '../../components/Icon.vue'
import { home, jointLimits, newPoint, request, taskNames } from '../../api.js'

export default defineComponent({
  components: { Icon },
  props: { bench: { type: Object, required: true } },
  setup(props) {
    const target = reactive(newPoint())
    const hand = ref(50)
    const step = ref(1)
    const taskName = computed(() => taskNames[props.bench.state.task?.state] || '等待操作')
    function read() {
      if (props.bench.state.status.connected) target.joints_deg = [...props.bench.state.status.joints_deg]
    }
    function jog(axis, direction) {
      const value = Number(target.joints_deg[axis]) + direction * step.value
      target.joints_deg[axis] = Math.max(jointLimits[axis][0], Math.min(jointLimits[axis][1], Number(value.toFixed(2))))
    }
    async function move(axis) {
      if (!await props.bench.confirm('确认关节运动', axis === undefined ? '将按六轴目标值执行运动，请确认路径与运动区域安全。' : `将移动 J${axis + 1}，其余轴保持设备当前回读值，请确认运动区域安全。`)) return
      return props.bench.perform(async () => {
        const status = await request('/status')
        const joints = axis === undefined ? [...target.joints_deg] : [...status.joints_deg]
        if (axis !== undefined) joints[axis] = target.joints_deg[axis]
        return request('/motion', 'POST', { ...target, joints_deg: joints, hand_action: 'none' })
      }, '运动任务已提交，以设备回读为准')
    }
    const format = (value) => props.bench.state.status.connected && Number.isFinite(value) ? value.toFixed(2) : '—'
    return { target, hand, step, jointLimits, home, taskName, read, jog, move, format }
  },
})
