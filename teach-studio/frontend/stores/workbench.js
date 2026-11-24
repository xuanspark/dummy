import { reactive } from 'vue'
import { request } from '../api/client.js'

export const state = reactive({
  page: 'settings',
  status: {},
  health: {},
  task: null,
  error: '',
  notice: '',
  busy: false,
})

export const stateNames = {
  accepted: '等待接收',
  running: '执行中',
  dwelling: '点位停留',
  paused: '已暂停',
  succeeded: '已完成',
  failed: '执行失败',
  stopped: '已停止',
  canceled: '已取消',
  interrupted: '执行中断，待核对',
}

let pollRunning = false

export async function refresh() {
  if (pollRunning) return
  pollRunning = true
  try {
    const [status, health] = await Promise.all([request('/status'), request('/health')])
    state.status = status
    state.health = health
    if (state.error.startsWith('连接失败：')) state.error = ''
    const taskId = status.active_task_id || state.task?.id
    if (taskId) {
      try {
        state.task = await request(`/tasks/${taskId}`)
      } catch (error) {
        if (error.status !== 404) throw error
        state.task = null
        state.notice = '当前数据库中没有该任务记录，已清除页面中的旧任务状态'
      }
    }
  } catch (error) {
    state.status = { ...state.status, connected: false }
    state.error = `连接失败：${error.message}`
  } finally {
    pollRunning = false
  }
}

export async function perform(operation, message) {
  if (state.busy) return
  state.busy = true
  state.error = ''
  state.notice = ''
  try {
    const result = await operation()
    if (result?.task_id) state.task = await request(`/tasks/${result.task_id}`)
    state.notice = message || result?.message || '操作完成'
    await refresh()
    return result
  } catch (error) {
    state.error = error.message
  } finally {
    state.busy = false
  }
}

export async function control(command) {
  if (!state.status.active_task_id) return
  return perform(
    () => request(`/tasks/${state.status.active_task_id}/control`, 'POST', { command }),
    '控制请求已提交，请以执行状态为准',
  )
}
