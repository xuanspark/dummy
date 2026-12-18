import { computed, shallowRef, ref, onScopeDispose } from 'vue'
import { createTerminalLog } from '../../../../test/cs/source/terminalLog.mjs'
import { receivePose } from '../TeachPanel/TeachPreview.js'

export function useFeedback() {
  const snapshot = shallowRef({ pose: null, remaining: 0 })
  const actual = computed(() => snapshot.value.pose)
  const live = computed(() => snapshot.value.live === true)
  const interval = computed(() => snapshot.value.interval)
  const rows = ref([])
  const log = createTerminalLog({ getRows: () => rows.value, setRows: value => { rows.value = value } })
  const status = computed(() => ({
    ...(snapshot.value.remaining ? snapshot.value.device : {}),
    connected: snapshot.value.remaining > 0,
    simulation: false,
    stale: !snapshot.value.remaining,
    joints_deg: actual.value?.slice(0, 6),
    hand_percent: actual.value?.[6],
  }))
  function receive(robot, logs) {
    if (robot?.runtime === 'serial' && robot.simulation === false &&
        Array.isArray(logs?.entries) && logs.session_id === robot.log_session_id) {
      log.receive(logs.entries, { sessionId: logs.session_id })
    }
    const next = receivePose(snapshot.value, robot)
    if (!next) return null
    snapshot.value = next
    return next.remaining
  }
  onScopeDispose(window.subscribe(receive))
  return { live, actual, status, interval, rows, log }
}
