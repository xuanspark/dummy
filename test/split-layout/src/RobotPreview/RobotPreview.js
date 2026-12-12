import { computed, defineComponent } from 'vue'

const fallbackJoints = [0, 0, 90, 0, 0, 0]

function finiteJoint(value, fallback) {
  return Number.isFinite(Number(value)) ? Number(value) : fallback
}

function projectArm(joints) {
  const yaw = (joints[0] * Math.PI) / 180
  const shoulder = ((90 - joints[1]) * Math.PI) / 180
  const elbow = shoulder - (joints[2] * Math.PI) / 180
  const wrist = ((joints[3] + joints[4]) * Math.PI) / 180
  const depth = Math.cos(yaw)
  const side = Math.sin(yaw)
  const points = [{ x: 150, y: 145 }]
  const lengths = [22, 64, 44, 19, 17]
  const angles = [Math.PI / 2, shoulder, elbow, elbow, elbow + wrist]

  lengths.forEach((length, index) => {
    const previous = points[index]
    const angle = angles[index]
    points.push({
      x: previous.x + Math.cos(angle) * length * depth,
      y: previous.y - Math.sin(angle) * length + side * Math.cos(angle) * length * 0.32,
    })
  })

  return points
}

function toolAngle(points) {
  const [start, tip] = points.slice(-2)
  return Math.atan2(tip.y - start.y, tip.x - start.x)
}

function frameArm(points) {
  const xs = points.map(point => point.x)
  const ys = points.map(point => point.y)
  const tip = points.at(-1)
  const angle = toolAngle(points)
  const dx = Math.cos(angle)
  const dy = Math.sin(angle)
  const left = Math.min(122, tip.x + 19 * dx - 8 * Math.abs(dy) - 1, Math.min(...xs) - 10)
  const right = Math.max(178, tip.x + 19 * dx + 8 * Math.abs(dy) + 1, Math.max(...xs) + 10)
  const top = Math.min(tip.y + 19 * dy - 8 * Math.abs(dx) - 1, Math.min(...ys) - 10)
  const bottom = Math.max(160, tip.y + 19 * dy + 8 * Math.abs(dx) + 1, Math.max(...ys) + 10)
  return [left - 3, top - 3, right - left + 6, bottom - top + 6].join(' ')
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
    const jointLabels = computed(() => points.value.map((point, index) => ({ ...point, name: `J${index + 1}` })))
    const viewBox = computed(() => frameArm(points.value))
    const toolTransform = computed(() => {
      const tip = points.value.at(-1)
      const angle = toolAngle(points.value) * 180 / Math.PI
      return `translate(${tip.x} ${tip.y}) rotate(${angle})`
    })
    const statusText = computed(() => props.bench.state.status?.simulation ? '离线模拟' : '设备反馈')
    return { viewBox, toolTransform, segments, jointLabels, joints, statusText }
  },
})
