import { computed, ref, watch } from 'vue'
import { createTerminalLog } from '../../../cs/source/terminalLog.mjs'
import { blend, sample, timing } from './Feedback.js'

export function useFeedback(live) {
    const actual = ref(null)
    const displayed = ref(null)
    const fresh = ref(false)
    const device = ref({})
    const interval = ref(null)
    const rows = ref([])
    const log = createTerminalLog({ getRows: () => rows.value, setRows: value => { rows.value = value } })
    const status = computed(() => ({
      ...(fresh.value ? device.value : {}),
      connected: fresh.value,
      simulation: false,
      stale: !fresh.value,
      joints_deg: actual.value?.slice(0, 6),
      hand_percent: actual.value?.[6],
    }))
    const bench = computed(() => ({ state: { status: {
      simulation: false,
      joints_deg: displayed.value?.slice(0, 6),
      hand_percent: displayed.value?.[6],
      stale: !fresh.value,
    } } }))
    let frame
    function receive(robot, logs) {
      if (robot?.runtime === 'serial' && robot.simulation === false &&
          Array.isArray(logs?.entries) && logs.session_id === robot.log_session_id) {
        log.receive(logs.entries, { sessionId: logs.session_id })
      }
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
    watch(live, (active, _, cleanup) => {
      if (!active) return
      const stop = window.subscribe(receive)
      cleanup(() => {
        stop()
        receive(null)
        actual.value = displayed.value = null
        device.value = {}
      })
    }, { immediate: true })
    return { actual, bench, status, interval, rows, log }
}
