import { computed, onMounted, onUnmounted, ref } from 'vue'
import RobotPreview from '../RobotPreview/RobotPreview.vue'
import { blend, sample } from './Feedback.js'

export default {
  components: { RobotPreview },
  props: { subscribe: { type: Function, required: true } },
  setup(props) {
    const actual = ref(null)
    const displayed = ref(null)
    const fresh = ref(false)
    const device = ref({})
    const back = new URLSearchParams(location.search).get('board') === '2'
      ? '../board2/index.html' : '../index.html'
    const bench = computed(() => ({ state: { status: {
      simulation: false,
      joints_deg: displayed.value?.slice(0, 6),
      hand_percent: displayed.value?.[6],
      stale: !fresh.value,
    } } }))
    let frame, stop
    function receive(robot) {
      const next = sample(robot)
      if (!next) {
        cancelAnimationFrame(frame)
        fresh.value = false
        displayed.value = actual.value
        return 0
      }
      const changedSession = robot.log_session_id !== device.value.log_session_id
      device.value = robot
      if (!fresh.value || changedSession || next.pose.some((v, i) => v !== actual.value[i])) {
        cancelAnimationFrame(frame)
        const from = displayed.value
        actual.value = next.pose
        if (!fresh.value || changedSession || document.hidden) {
          displayed.value = next.pose
        } else {
          const start = performance.now()
          function draw(now) {
            displayed.value = blend(from, next.pose, now - start)
            if (now - start < 160) frame = requestAnimationFrame(draw)
          }
          draw(start)
        }
      }
      fresh.value = true
      return next.remaining
    }
    onMounted(() => { stop = props.subscribe(receive) })
    onUnmounted(() => {
      stop?.()
      cancelAnimationFrame(frame)
    })
    return { actual, bench, back, device, fresh }
  },
}
