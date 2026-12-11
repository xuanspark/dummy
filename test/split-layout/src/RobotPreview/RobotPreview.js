import { computed, defineComponent } from 'vue'

const fallbackJoints = [0, 0, 90, 0, 0, 0]

function finiteJoint(value, fallback) {
  return Number.isFinite(Number(value)) ? Number(value) : fallback
}

function projectArm(joints) {
  const yaw = (joints[0] * Math.PI) / 180
  const shoulder = ((joints[1] - 15) * Math.PI) / 180
  const elbow = ((joints[2] - 90) * Math.PI) / 180
  const wrist = ((joints[3] + joints[4]) * Math.PI) / 180
  const depth = Math.cos(yaw)
  const side = Math.sin(yaw)
  const points = [{ x: 150, y: 145, depth: 0 }]
  const lengths = [28, 42, 35, 26]
  const angles = [shoulder, shoulder + elbow, shoulder + elbow + wrist, shoulder + elbow + wrist]

  lengths.forEach((length, index) => {
    const previous = points[index]
    const angle = angles[index]
    points.push({
      x: previous.x + Math.cos(angle) * length * depth,
      y: previous.y - Math.sin(angle) * length,
      depth: previous.depth + side * length,
    })
  })

  return points
}

export default defineComponent({
  name: 'RobotPreview',
  props: { bench: { type: Object, required: true } },
  setup(props) {
    const joints = computed(() => {
      const values = props.bench.state.status?.joints_deg || fallbackJoints
      return fallbackJoints.map((fallback, index) => finiteJoint(values[index], fallback))
    })
    const points = computed(() => projectArm(joints.value))
    const segments = computed(() => points.value.slice(0, -1).map((point, index) => ({
      start: point,
      end: points.value[index + 1],
      index,
    })))
    const jointLabels = computed(() => points.value.slice(1).map((point, index) => ({ ...point, name: `J${index + 1}` })))
    const statusText = computed(() => props.bench.state.status?.simulation ? '离线模拟' : '设备反馈')
    return { points, segments, jointLabels, joints, statusText }
  },
})
