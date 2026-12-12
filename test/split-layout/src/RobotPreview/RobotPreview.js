import { computed, defineComponent } from 'vue'

const fallbackJoints = [0, 0, 90, 0, 0, 0]

function finiteJoint(value, fallback) {
  return Number.isFinite(Number(value)) ? Number(value) : fallback
}

function projectArm(joints) {
  const yaw = (joints[0] * Math.PI) / 180
  const shoulder = ((90 - joints[1]) * Math.PI) / 180
  const elbow = shoulder - (joints[2] * Math.PI) / 180
  const roll = joints[3] * Math.PI / 180
  const bend = joints[4] * Math.PI / 180
  const depth = Math.cos(yaw)
  const side = Math.sin(yaw)
  const points = [{ x: 150, y: 145 }]
  const lengths = [22, 64, 44, 19]
  const angles = [Math.PI / 2, shoulder, elbow, elbow]

  lengths.forEach((length, index) => {
    const previous = points[index]
    const angle = angles[index]
    points.push({
      x: previous.x + Math.cos(angle) * length * depth,
      y: previous.y - Math.sin(angle) * length + side * Math.cos(angle) * length * 0.32,
    })
  })

  // J4 旋转腕部弯折平面，J5 在该平面内弯折。
  const radial = Math.cos(elbow) * Math.cos(bend) - Math.sin(elbow) * Math.sin(bend) * Math.cos(roll)
  const vertical = Math.sin(elbow) * Math.cos(bend) + Math.cos(elbow) * Math.sin(bend) * Math.cos(roll)
  const lateral = Math.sin(bend) * Math.sin(roll)
  const wrist = points.at(-1)
  points.push({
    x: wrist.x + 17 * (radial * depth - lateral * side),
    y: wrist.y + 17 * ((radial * side + lateral * depth) * 0.32 - vertical),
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
    const jointLabels = computed(() => points.value.map((point, index) => ({
      ...point, name: `J${index + 1}`, angle: joints.value[index],
    })))
    const viewBox = computed(() => frameArm(points.value))
    const toolTransform = computed(() => {
      const tip = points.value.at(-1)
      const angle = toolAngle(points.value) * 180 / Math.PI
      return `translate(${tip.x} ${tip.y}) rotate(${angle})`
    })
    const gripperPath = computed(() => {
      const roll = (joints.value[3] + joints.value[5]) * Math.PI / 180
      const opening = (props.bench.state.status.hand_percent ?? 0) / 100
      const spread = 2.8 + 4.2 * opening
      const dx = spread * Math.sin(roll) * 2 / 7
      const dy = spread * Math.cos(roll)
      return [
        'M6 0 H10',
        `M${10 - dx} ${-dy} L${10 + dx} ${dy}`,
        ...[-1, 1].map(sign =>
          `M${10 + sign * dx} ${sign * dy} h7 l2 ${-sign * dy * 2 / 7}`
        ),
      ].join(' ')
    })
    const statusText = computed(() => props.bench.state.status?.simulation ? '离线模拟' : '设备反馈')
    return { viewBox, toolTransform, gripperPath, segments, jointLabels, joints, statusText }
  },
})
