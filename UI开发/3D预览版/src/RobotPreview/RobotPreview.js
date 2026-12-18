import { computed, defineComponent, onMounted, onUnmounted, ref, watch } from 'vue'
import { createViewer } from './Viewer.js'
import { jointLimits, handLimits } from '../../runtime/api.js'

const ranges = [...jointLimits, handLimits]

// 沿肩肘轴正侧视，避免透视方向掩盖折叠间隙。
const defaultYaw = 0
const defaultPitch = 0

export default defineComponent({
  name: 'RobotPreview',
  props: { status: { type: Object, required: true } },
  setup(props) {
    const canvas = ref(null)
    const stage = ref(null)
    const error = ref('')
    const locked = ref(true)
    const closeUp = ref(true)
    let zoom = 1
    // 数字与网格取同一个状态快照，不用默认姿态填补缺失帧。
    const pose = computed(() => {
      const snapshot = props.status
      if (typeof snapshot.simulation !== 'boolean') return null
      const angles = snapshot?.joints_deg
      if (!Array.isArray(angles) || angles.length !== 6 || !angles.every(Number.isFinite)) return null
      return [...angles, snapshot.hand_percent ?? null]
    })
    const readings = computed(() => ranges.map(([min, max], index) => {
      const value = pose.value?.[index]
      const unit = index === 6 ? '%' : '°'
      const known = Number.isFinite(value)
      const outside = known && (value < min || value > max)
      return {
        label: 'J' + (index + 1),
        text: known ? value.toFixed(1) + unit : '—',
        range: min + unit + ' ～ ' + max + unit,
        // 仅约束标记在刻度内，越界读数仍原样显示。
        position: known ? Math.max(0, Math.min(1, (value - min) / (max - min))) * 100 : null,
        outside,
      }
    }))
    const statusText = computed(() => {
      const s = props.status
      if (s.simulation === false) return !pose.value ? '等待实机反馈'
        : s.stale ? '反馈中断 · 保持最后姿态' : '实机反馈'
      if (s.state === 'PAUSED') return '模拟暂停'
      const progress = s.point_progress
      if (progress) {
        const { number, axis, target, phase, percent } = progress
        const label = '模拟 · 第 ' + number + ' 点 · ' + phase
        if (!s.active || phase === '停留中') return label
        const unit = axis === 6 ? '%' : '°'
        return label + ' · J' + (axis + 1) + ' ' + pose.value[axis].toFixed(1) + unit +
          ' → ' + target.toFixed(1) + unit + ' · ' + percent + '%'
      }
      if (s.teaching) return '模拟拖动示教'
      return s.active ? '模拟执行' : '离线模拟'
    })
    let viewer, observer, frame, pointer
    let yaw = defaultYaw
    let pitch = defaultPitch
    function renderPose() {
      if (viewer && pose.value) viewer.render(pose.value, yaw, pitch, zoom, closeUp.value)
    }
    function draw() {
      if (!viewer || frame) return
      frame = requestAnimationFrame(() => {
        frame = null
        renderPose()
      })
    }
    // 与读数一起提交给浏览器，避免快速反向时模型还停在上一帧。
    watch(pose, (values, previous) => {
      if (!values || values.every((v, i) => v === previous?.[i])) return
      if (frame) cancelAnimationFrame(frame)
      frame = null
      renderPose()
    }, { flush: 'post' })
    function start(event) {
      if (locked.value || event.button !== 0) return
      event.target.setPointerCapture(event.pointerId)
      const { width, height } = canvas.value.getBoundingClientRect()
      pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, yaw, pitch, width, height }
    }
    function drag(event) {
      if (locked.value || pointer?.id !== event.pointerId || !event.target.hasPointerCapture(event.pointerId)) return
      const turn = 2 * Math.PI
      yaw = (pointer.yaw - turn * (event.clientX - pointer.x) / pointer.width) % turn
      pitch = (pointer.pitch + turn * (event.clientY - pointer.y) / pointer.height) % turn
      draw()
    }
    function scale(event) {
      if (locked.value) return
      zoom = Math.max(0.45, Math.min(2, zoom * Math.exp(-event.deltaY * 0.001)))
      draw()
    }
    function toggleLock() {
      pointer = null
      locked.value = !locked.value
      // 自由查看允许放大细节，重新锁定时一次性恢复全行程所需的视野。
      if (locked.value) zoom = Math.min(1, zoom)
      draw()
    }
    function switchView(value) {
      closeUp.value = value
      reset()
    }
    function reset() {
      pointer = null
      locked.value = true
      zoom = 1
      yaw = defaultYaw
      pitch = defaultPitch
      draw()
    }
    onMounted(async () => {
      try {
        const instance = await createViewer(canvas.value, !canvas.value.closest('.board-two'))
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
    return { canvas, stage, readings, pose, statusText, error, start, drag, reset, locked, toggleLock, scale,
      closeUp, switchView }
  },
})
