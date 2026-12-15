import { computed, defineComponent, onMounted, onUnmounted, ref, watch } from 'vue'
import { createViewer } from './Viewer.js'

const jointLimits = [[-180, 180], [-75, 75], [0, 180], [-180, 180], [-180, 180], [-180, 180]]
const handLimits = [0, 100]
const ranges = [...jointLimits, handLimits]

export default defineComponent({
  name: 'RobotPreview',
  props: { status: { type: Object, required: true } },
  setup(props) {
    const canvas = ref(null)
    const stage = ref(null)
    const error = ref('')
    const locked = ref(true)
    const closeUp = ref(true)
    let viewer
    let observer
    let frame
    let pointer
    let zoom = 1
    let yaw = 0
    let pitch = 0

    const normalized = computed(() => {
      const source = props.status || {}
      const joints = Array.isArray(source.joints_deg) ? source.joints_deg : null
      const hand = Number.isFinite(Number(source.hand_percent))
        ? Number(source.hand_percent)
        : Number.isFinite(Number(source.hand_opening_percent))
          ? Number(source.hand_opening_percent)
          : null
      return { ...source, joints_deg: joints, hand_percent: hand }
    })
    const pose = computed(() => {
      const joints = normalized.value.joints_deg
      if (!Array.isArray(joints) || joints.length !== 6 || !joints.every(Number.isFinite)) return null
      return [...joints, normalized.value.hand_percent]
    })
    const statusText = computed(() => {
      if (!pose.value) return normalized.value.simulation === false ? '等待实机反馈' : '等待姿态数据'
      if (normalized.value.simulation === false) return normalized.value.stale ? '实机反馈中断，保持最后有效姿态' : '实机实时反馈'
      if (normalized.value.teaching) return '软件示教预览'
      if (normalized.value.active) return '软件执行预览'
      return '当前姿态'
    })
    const readings = computed(() => ranges.map(([min, max], index) => {
      const value = pose.value?.[index]
      const known = Number.isFinite(value)
      const unit = index === 6 ? '%' : '°'
      return {
        label: 'J' + (index + 1),
        text: known ? value.toFixed(1) + unit : '—',
        range: min + unit + ' 至 ' + max + unit,
        position: known ? Math.max(0, Math.min(1, (value - min) / (max - min))) * 100 : null,
        outside: known && (value < min || value > max),
      }
    }))

    function render() {
      if (viewer && pose.value) viewer.render(pose.value, yaw, pitch, zoom, closeUp.value)
    }
    function draw() {
      if (frame) return
      frame = requestAnimationFrame(() => { frame = null; render() })
    }
    watch(pose, draw, { flush: 'post' })
    function start(event) {
      if (locked.value || event.button !== 0) return
      event.target.setPointerCapture(event.pointerId)
      const rect = canvas.value.getBoundingClientRect()
      pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, yaw, pitch, width: rect.width, height: rect.height }
    }
    function drag(event) {
      if (locked.value || pointer?.id !== event.pointerId) return
      const turn = 2 * Math.PI
      yaw = (pointer.yaw - turn * (event.clientX - pointer.x) / pointer.width) % turn
      pitch = (pointer.pitch + turn * (event.clientY - pointer.y) / pointer.height) % turn
      draw()
    }
    function scale(event) {
      if (!locked.value) { zoom = Math.max(0.45, Math.min(2, zoom * Math.exp(-event.deltaY * 0.001))); draw() }
    }
    function reset() { pointer = null; locked.value = true; zoom = 1; yaw = 0; pitch = 0; draw() }
    function toggleLock() { locked.value = !locked.value; if (locked.value) zoom = Math.min(1, zoom); draw() }
    onMounted(async () => {
      try {
        viewer = await createViewer(canvas.value, false)
        observer = new ResizeObserver(draw)
        observer.observe(stage.value)
        draw()
      } catch (cause) {
        error.value = '3D模型加载失败，请检查浏览器 WebGL 支持'
        console.error(cause)
      }
    })
    onUnmounted(() => { observer?.disconnect(); cancelAnimationFrame(frame); viewer?.dispose() })
    return { canvas, stage, error, locked, closeUp, pose, readings, statusText, start, drag, scale, reset, toggleLock }
  },
})
