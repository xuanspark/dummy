export const COMMAND_CONFIRMATION_WINDOW_MS = 5 * 60 * 1000

function deviceKey(status = {}) {
  return [
    status.log_session_id || '',
    status.port || '',
    status.simulation ? 'simulation' : 'device',
    status.connected ? 'connected' : 'disconnected',
  ].join('|')
}

export function createCommandConfirmation(now = Date.now, windowMs = COMMAND_CONFIRMATION_WINDOW_MS) {
  let expiresAt = 0
  let key = ''

  function active(status = {}) {
    return Boolean(status.connected && expiresAt > now() && key === deviceKey(status))
  }

  function grant(status = {}) {
    if (!status.connected) return false
    key = deviceKey(status)
    expiresAt = now() + windowMs
    return true
  }

  function touch(status = {}) {
    if (!active(status)) return false
    expiresAt = now() + windowMs
    return true
  }

  function clear() {
    expiresAt = 0
    key = ''
  }

  return { active, grant, touch, clear }
}
