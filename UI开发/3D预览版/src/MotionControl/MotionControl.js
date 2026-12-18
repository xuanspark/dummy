import { computed, watch } from 'vue'
import MotionControl from '../../../../test/cs/source/Integrated/MotionControl/MotionControl.js'
import { handLimits, slideHand as setOpening, slideJoint, setPointSpeed } from '../../runtime/api.js'

export default {
  ...MotionControl,
  setup(props) {
    const view = MotionControl.setup(props)
    const { bench } = props
    const status = computed(() => bench.state.status)
    watch(() => status.value.command_mode, mode => {
      view.commandMode.value = mode ?? 2
    }, { immediate: true })
    const execution = computed(() => {
      const s = status.value
      if (s.simulation === false) return bench.robotName.value
      if (s.state === 'EMERGENCY_STOP') return '急停锁定'
      if (!s.connected) return '已断开'
      const phase = s.state === 'PAUSED' ? '已暂停' : s.motion_label
      if (s.active) return s.executing_speed == null ? phase + ' · 手爪' : phase + ' · 执行速度 ' + s.executing_speed
      return s.enabled ? '待机' : '已失能'
    })
    watch(() => status.value.joint_speed, speed => {
      view.target.speed = speed ?? 45
    }, { immediate: true })
    function changeSpeed() {
      setPointSpeed(view.target.speed)
      bench.refresh()
      view.target.speed = status.value.joint_speed
    }
    const ready = computed(() => bench.state.status.simulation === true &&
      bench.state.status.state === 'NORMAL' && bench.canMove.value)
    const canSlide = computed(() => ready.value && status.value.command_mode !== 4)
    const canSlideHand = computed(() => ready.value && bench.state.status.hand_online &&
      bench.state.status.hand_reference && bench.state.status.hand_calibrated && status.value.hand_enabled)

    function slideHand(event) {
      if (!canSlideHand.value) return
      setOpening(event.target.valueAsNumber)
      bench.refresh()
    }

    function slide(axis, event) {
      if (canSlide.value) {
        slideJoint(axis, event.target.valueAsNumber)
      }
      bench.refresh()
    }
    return { ...view, handLimits, slide, canSlide, slideHand, canSlideHand, changeSpeed, execution }
  },
}
