import { computed } from 'vue'

export default {
  props: { bench: { type: Object, required: true } },
  setup(props) {
    const status = computed(() => props.bench.state.status)
    const task = computed(() => props.bench.state.task)
    const joints = computed(() => Array.from({ length: 6 }, (_, index) => ({
      name: `J${index + 1}`,
      value: Number.isFinite(status.value.joints_deg?.[index])
        ? `${status.value.joints_deg[index].toFixed(1)}°` : '—',
    })))
    const hand = computed(() => Number.isFinite(status.value.hand_percent) ? `${status.value.hand_percent.toFixed(0)}%` : '—')
    const progress = computed(() => {
      const completed = task.value?.completed_points || 0
      const total = task.value?.total_points || 0
      return { completed, total, percent: total ? Math.min(100, completed / total * 100) : 0 }
    })
    const stateName = computed(() => ({
      NORMAL: status.value.enabled ? '示例已使能' : '示例已失能',
      PAUSED: '示例已暂停', EMERGENCY_STOP: '示例急停锁定',
    })[status.value.state] || '等待示例状态')
    const points = computed(() => {
      // 仅用于布局演示的二维投影，不使用机械臂实际几何参数。
      const angles = status.value.joints_deg || [0, 0, 90, 0, 0, 0]
      const shoulder = ((angles[1] || 0) - 65) * Math.PI / 180
      const elbow = shoulder + ((angles[2] || 90) - 90) * Math.PI / 180
      const first = { x: 72, y: 203 }
      const second = { x: first.x + 84 * Math.cos(shoulder), y: first.y + 84 * Math.sin(shoulder) }
      const third = { x: second.x + 69 * Math.cos(elbow), y: second.y + 69 * Math.sin(elbow) }
      const tip = { x: third.x + 34, y: third.y + 8 }
      return { line: [first, second, third, tip].map(point => `${point.x},${point.y}`).join(' '),
        joints: [first, second, third], tip }
    })
    return { status, joints, hand, progress, stateName, points }
  },
}
