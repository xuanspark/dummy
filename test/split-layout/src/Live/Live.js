import { computed, onMounted, onUnmounted, ref } from 'vue'
import RobotPreview from '../RobotPreview/RobotPreview.vue'
import { blend, sample, timing } from './Feedback.js'

export default {
  components: { RobotPreview },
  props: { subscribe: { type: Function, required: true } },
  setup(props) {
    const actual = ref(null)
    const displayed = ref(null)
    const fresh = ref(false)
    const device = ref({})
    const interval = ref(null)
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
      const tick = robot && timing(device.value, robot)
      if (robot?.connected && !tick) return null
      const next = sample(robot)
      if (!next) {
        cancelAnimationFrame(frame)
        fresh.value = false
        interval.value = null
        displayed.value = actual.value
        return 0
      }
      interval.value = fresh.value ? tick.interval : null
      device.value = robot
      if (!fresh.value || !tick.duration || next.pose.some((v, i) => v !== actual.value[i])) {
        cancelAnimationFrame(frame)
        const from = displayed.value
        actual.value = next.pose
        if (!fresh.value || !tick.duration || document.hidden || robot.fault !== 'none' ||
            ['EMERGENCY_STOP', 'PAUSED'].includes(robot.state)) {
          displayed.value = next.pose
        } else {
          const start = performance.now()
          function draw(now) {
            displayed.value = blend(from, next.pose, now - start, tick.duration)
            if (now - start < tick.duration) frame = requestAnimationFrame(draw)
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
    return { actual, bench, back, device, fresh, interval }
  },
}
