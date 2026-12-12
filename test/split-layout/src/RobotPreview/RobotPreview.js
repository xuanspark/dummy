import { computed, defineComponent, onMounted, onUnmounted, ref, watch } from 'vue'
import { createViewer } from './Viewer.js'

// 沿肩肘轴正侧视，避免透视方向掩盖折叠间隙。
const defaultYaw = 0
const defaultPitch = 0
const restPose = [0, -75, 180, 0, 0, 0]
const isRest = angles => restPose.every((angle, i) => angles?.[i] === angle)

export default defineComponent({
  name: 'RobotPreview',
  props: { bench: { type: Object, required: true } },
  setup(props) {
    const canvas = ref(null)
    const stage = ref(null)
    const error = ref('')
    const status = computed(() => props.bench.state.status)
    const joints = computed(() => status.value?.joints_deg ?? [0, 0, 90, 0, 0, 0])
    const pose = computed(() => [...joints.value, status.value?.hand_percent ?? 0])
    const statusText = computed(() => status.value?.simulation ? '离线模拟' : '设备反馈')
    let viewer, observer, frame, previous, pointer
    let yaw = defaultYaw
    let pitch = defaultPitch
    function draw() {
      if (!viewer || frame) return
      frame = requestAnimationFrame(() => {
        frame = null
        viewer.render(pose.value, yaw, pitch)
      })
    }
    watch(pose, values => {
      // 仅在进入休息位时对齐视角，后续轮询和手爪变化不打断旋转。
      if (isRest(values) && !isRest(previous)) reset()
      else if (values.some((v, i) => v !== previous?.[i])) draw()
      previous = values
    })
    function start(event) {
      event.target.setPointerCapture(event.pointerId)
      pointer = [event.clientX, event.clientY, yaw, pitch]
    }
    function drag(event) {
      if (!pointer || !event.target.hasPointerCapture(event.pointerId)) return
      yaw = pointer[2] - (event.clientX - pointer[0]) * 0.01
      pitch = Math.max(-1.45, Math.min(1.45, pointer[3] + (event.clientY - pointer[1]) * 0.01))
      draw()
    }
    function reset() {
      yaw = defaultYaw
      pitch = defaultPitch
      draw()
    }
    onMounted(async () => {
      try {
        const instance = await createViewer(canvas.value)
        if (!stage.value) return instance.dispose()
        viewer = instance
        observer = new ResizeObserver(draw)
        observer.observe(stage.value)
        draw()
      } catch (cause) {
        error.value = '模型加载失败，请检查三维渲染支持'
        console.error(cause)
      }
    })
    onUnmounted(() => {
      observer?.disconnect()
      cancelAnimationFrame(frame)
      viewer?.dispose()
    })
    return { canvas, stage, joints, statusText, error, start, drag, reset }
  },
})
