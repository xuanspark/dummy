import { computed } from 'vue'
import MotionControl from '../../../cs/source/Integrated/MotionControl/MotionControl.js'
import { slideJoint } from '../../runtime/api.js'

export default {
  ...MotionControl,
  setup(props) {
    const view = MotionControl.setup(props)
    const { bench } = props
    const validSpeed = computed(() => view.target.speed >= 0.1 && view.target.speed <= 30)
    const canSlide = computed(() => bench.state.status.simulation === true &&
      bench.state.status.state === 'NORMAL' && bench.canMove.value && validSpeed.value)

    function slide(axis, event) {
      if (canSlide.value) {
        slideJoint(axis, event.target.valueAsNumber, view.target.speed, event.type === 'change')
      }
      bench.refresh()
    }
    return { ...view, slide, canSlide, validSpeed }
  },
}
