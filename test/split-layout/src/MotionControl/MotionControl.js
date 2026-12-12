import { computed } from 'vue'
import MotionControl from '../../../cs/source/Integrated/MotionControl/MotionControl.js'
import { request, slideJoint } from '../../runtime/api.js'

export default {
  ...MotionControl,
  setup(props) {
    const view = MotionControl.setup(props)
    const { bench } = props
    const validSpeed = computed(() => view.target.speed >= 0.1 && view.target.speed <= 30)
    const ready = computed(() => bench.state.status.simulation === true &&
      bench.state.status.state === 'NORMAL' && bench.canMove.value)
    const canSlide = computed(() => ready.value && validSpeed.value)
    const canSlideHand = computed(() => ready.value && bench.state.status.hand_online &&
      bench.state.status.hand_reference && bench.state.status.hand_calibrated)

    async function slideHand(event) {
      if (!canSlideHand.value) return
      await request('/device/command', 'POST', { command: '!HD_POS ' + event.target.valueAsNumber })
      bench.refresh()
    }

    function slide(axis, event) {
      if (canSlide.value) {
        slideJoint(axis, event.target.valueAsNumber, view.target.speed)
      }
      bench.refresh()
    }
    return { ...view, slide, canSlide, slideHand, canSlideHand, validSpeed }
  },
}
