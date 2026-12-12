import { computed, defineComponent, onMounted, onUnmounted, ref, watch } from 'vue'
import { createViewer } from './Viewer.js'
import { restPose } from '../../runtime/api.js'
import { jointMotion } from './JointMotion.js'

// 沿肩肘轴正侧视，避免透视方向掩盖折叠间隙。
const defaultYaw = 0
const defaultPitch = 0

export default defineComponent({
  name: 'RobotPreview',
  props: { bench: { type: Object, required: true } },
  setup(props) {
    const canvas = ref(null)
    const stage = ref(null)
    const error = ref('')
    const status = computed(() => props.bench.state.status)
    const target = computed(() => status.value?.joints_deg ?? restPose)
    const joints = ref([...target.value])
    const opening = computed(() => status.value?.hand_percent ?? 0)
    const statusText = computed(() => status.value?.simulation ? '离线模拟' : '设备反馈')
    let viewer, observer, frame, motion, pointer
    let yaw = defaultYaw
    let pitch = defaultPitch
    function draw() {
      if (!viewer || frame) return
      frame = requestAnimationFrame(now => {
        frame = null
        if (motion) {
          joints.value = motion.sample(now)
          if (now >= motion.end) motion = null
          else draw()
        }
        viewer.render([...joints.value, opening.value], yaw, pitch)
      })
    }
    watch(target, (values, previous) => {
      if (values.every((v, i) => v === previous[i])) return
      // 滑条直接显示当前采样；预设切换从屏幕上正在显示的坐标起步。
      motion = viewer && !status.value?.manual_slide
        ? jointMotion(joints.value, [...values], performance.now())
        : null
      if (!motion) joints.value = [...values]
      draw()
    })
    watch(opening, draw)
    function start(event) {
      event.target.setPointerCapture(event.pointerId)
      const { width, height } = canvas.value.getBoundingClientRect()
      pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, yaw, pitch, width, height }
    }
    function drag(event) {
      if (pointer?.id !== event.pointerId || !event.target.hasPointerCapture(event.pointerId)) return
      const turn = 2 * Math.PI
      yaw = (pointer.yaw - turn * (event.clientX - pointer.x) / pointer.width) % turn
      pitch = (pointer.pitch + turn * (event.clientY - pointer.y) / pointer.height) % turn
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
