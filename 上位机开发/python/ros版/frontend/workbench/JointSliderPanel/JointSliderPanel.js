import { home, jointLimits, newPoint, request } from '../api.js'
import { jogAllowed } from '../diagnostics.mjs'

const ranges = [...jointLimits, [0, 100]]

function validPose(status) {
  return status.joints_deg?.length === 6 && status.joints_deg.every(Number.isFinite)
}

function validHand(status) {
  return status.hand_reference !== false && status.hand_online !== false &&
    status.hand_calibrated !== false && Number.isFinite(status.hand_percent)
}

export default {
  name: 'JointSliderPanel',
  props: { bench: { type: Object, required: true } },
  data() {
    return { draft: null }
  },
  computed: {
    motionSpeed: {
      get() {
        return this.bench.state.motion_speed
      },
      set(value) {
        this.bench.state.motion_speed = value
      },
    },
    canMove() {
      return jogAllowed(this.bench.state.status) && !this.bench.controlBusy.value
    },
    caption() {
      const { status } = this.bench.state
      if (!status.connected) return 'J1-J7 · 未连接'
      if (this.draft) return 'J' + this.draft.index + ' · 目标值，松开后确认'
      if (status.hand_feedback_reason === 'timeout') return 'J7 · 开度反馈超时'
      if (status.hand_reference === false) {
        if (status.hand_online === false) return 'J7 · 手爪离线'
        if (status.hand_calibrated === false) return 'J7 · 手爪未标定'
        return 'J7 · 启动时自动建立开度参考'
      }
      return 'J1-J7 · 设备回读'
    },
    joints() {
      const { status } = this.bench.state
      return ranges.map(([min, max], axis) => {
        const index = axis + 1
        const known = status.connected && (index === 7 ? validHand(status) : validPose(status))
        const actual = index === 7 ? status.hand_percent : status.joints_deg?.[axis]
        const value = this.draft?.index === index ? this.draft.value : known ? actual : null
        return { index, min, max, value, initial: home[axis] ?? 0, available: this.canMove && known }
      })
    },
  },
  watch: {
    canMove(allowed) {
      if (!allowed) this.draft = null
    },
  },
  methods: {
    formatValue({ index, value }) {
      if (!Number.isFinite(value)) return '—'
      return index === 7 ? value.toFixed(0) + '%' : value.toFixed(2) + '°'
    },
    async move(joint, value) {
      const { bench } = this
      const { index, min, max } = joint
      const session = bench.state.status.log_session_id
      const hand = index === 7
      try {
        if (!joint.available || !Number.isFinite(value) || value < min || value > max) return
        if (!Number.isFinite(this.motionSpeed) || this.motionSpeed < 0.1 || this.motionSpeed > 100) {
          bench.log('运动速度请输入 0.1～100%', 'warning')
          return
        }
        const target = this.formatValue({ index, value })
        const detail = hand ? '仅调节手爪开度' : `其余五轴保持最新回读位置，运动速度为 ${this.motionSpeed}%`
        if (!await bench.confirmCommand('确认关节运动',
          `将 J${index} 调至 ${target}，${detail}。请确认路径与运动区域安全。`)) return

        // 拖动时只显示目标；确认后再次查询，避免沿用拖动前的其它轴角度。
        const result = await bench.perform(async () => {
          const status = await request('/status')
          const current = bench.state.status
          if (!jogAllowed(status) || !jogAllowed(current) || bench.controlBusy.value ||
            status.log_session_id !== session || current.log_session_id !== session) {
            throw new Error('设备状态已变化，本次运动已取消')
          }
          if (hand) {
            if (!validHand(status) || !Number.isInteger(value)) throw new Error('J7 开度或反馈无效，本次调节已取消')
            const point = newPoint()
            point.joints_deg = [...status.joints_deg]
            point.hand_action = 'percent'
            point.hand_percent = value
            point.speed = this.motionSpeed
            return request('/motion/jog', 'POST', point)
          }
          if (!validPose(status)) throw new Error('关节位置回读不完整，本次运动已取消')
          const point = newPoint()
          point.joints_deg = [...status.joints_deg]
          point.joints_deg[index - 1] = value
          point.speed = this.motionSpeed
          return request('/motion/jog', 'POST', point)
        })
        if (result !== null && result !== undefined) bench.markCommandConfirmed()
      } finally {
        this.draft = null
      }
    },
  },
}
