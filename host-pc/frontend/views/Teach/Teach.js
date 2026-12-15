import { computed, defineComponent, onMounted, reactive, ref } from 'vue'
import { request } from '../../api/client.js'
import { state, stateNames, perform, logMessage } from '../../stores/workbench.js'
import { defaultConfig } from '../../data/teachDefaults.js'

export default defineComponent({
  name: 'Teach',
  props: { executeCommand: { type: Function, required: true } },
  setup() {
    const programs = ref([])
    const program = reactive({ id: null, name: '示教1', note: '', points: [], revision: null })
    const options = reactive({ loops: 1, speed_scale: 1, start_index: 0 })
    const dirty = ref(false)
    const history = ref([])
    const editorMode = ref('edit')
    const selectedPoint = ref(0)
    const jointLimits = Object.values(defaultConfig.jointLimits)
    const currentPoint = computed(() => program.points[selectedPoint.value])
    const canTeach = computed(() => !state.busy && state.status.connected && !state.status.active_task_id)
    const canRun = computed(() => canTeach.value && !state.status.teaching)
    const programSlots = computed(() => {
      const slots = Array(Math.max(14, programs.value.length)).fill(null)
      const remaining = []
      for (const item of programs.value) {
        const number = Number(item.name.match(/^示教([1-9]\d*)$/)?.[1])
        if (number >= 1 && number <= 14) slots[number - 1] = item
        else remaining.push(item)
      }
      for (const item of remaining) slots[slots.indexOf(null)] = item
      return slots
    })
    const point = () => ({
      joints_deg: [0, 0, 90, 0, 0, 0], hand_action: 'none', hand_percent: 0,
      speed: 5, dwell_ms: 0, time_ms: 0, kind: 'edit', note: '',
    })
    program.points.push(point())
    const reload = async () => { programs.value = await request('/programs') }
    const apply = (value) => {
      Object.assign(program, value)
      dirty.value = false
      selectedPoint.value = Math.min(selectedPoint.value, Math.max(0, value.points.length - 1))
      options.start_index = Math.min(options.start_index, Math.max(0, value.points.length - 1))
    }
    const selectProgram = (item, index) => {
      if (state.busy) return
      if (!item) return newProgram(`示教${index + 1}`)
      if (dirty.value && !window.confirm('当前修改尚未保存，确定切换程序吗？')) return
      return perform(async () => { apply(await request(`/programs/${item.id}`)) }, '程序已读取')
    }
    const newProgram = (name) => {
      if (dirty.value && !window.confirm('当前修改尚未保存，确定新建程序吗？')) return
      let number = 1
      while (programs.value.some((item) => item.name === `示教${number}`)) number += 1
      Object.assign(program, { id: null, name: name || `示教${number}`, note: '', points: [point()], revision: null })
      dirty.value = false
      options.start_index = 0
      selectedPoint.value = 0
    }
    const saveData = async () => {
      const body = { name: program.name, note: program.note, points: program.points, expected_revision: program.revision }
      const saved = program.id
        ? await request(`/programs/${program.id}`, 'PUT', body)
        : await request('/programs', 'POST', body)
      apply(saved)
      await reload()
      return saved
    }
    const save = () => perform(saveData, '程序已保存')
    const add = () => {
      if (program.points.length >= 1000) return
      program.points.push(point())
      selectedPoint.value = program.points.length - 1
      dirty.value = true
    }
    const copyPoint = (index) => {
      const source = program.points[index]
      program.points.splice(index + 1, 0, { ...source, joints_deg: [...source.joints_deg] })
      selectedPoint.value = index + 1
      dirty.value = true
    }
    const removePoint = (index) => {
      if (program.points.length <= 1) return
      program.points.splice(index, 1)
      selectedPoint.value = Math.min(index, program.points.length - 1)
      dirty.value = true
    }
    const movePoint = (index, offset) => {
      const target = index + offset
      if (target < 0 || target >= program.points.length) return
      const [item] = program.points.splice(index, 1)
      program.points.splice(target, 0, item)
      selectedPoint.value = target
      dirty.value = true
    }
    const handValue = (value) => value.hand_action === 'none' ? '' : value.hand_action === 'open' ? 100 : value.hand_action === 'close' ? 0 : value.hand_percent
    const setHand = (value, input) => {
      value.hand_action = input === '' ? 'none' : 'percent'
      value.hand_percent = input === '' ? 0 : Number(input)
      dirty.value = true
    }
    const record = () => perform(async () => {
      await saveData()
      apply(await request(`/programs/${program.id}/record`, 'POST'))
    }, '当前位置已追加并保存')
    const run = () => perform(async () => {
      await saveData()
      return request(`/programs/${program.id}/run`, 'POST', options)
    }, '程序已保存并提交执行')
    const runPoint = (value) => perform(() => {
      logMessage(`模拟执行点位：${value.joints_deg.join(',')}`, 'sent')
      return request('/motion', 'POST', value)
    }, '单点模拟任务已提交')
    const loadHistory = () => perform(async () => { history.value = await request('/tasks') }, '执行记录已读取')
    const inspectTask = (taskId) => perform(async () => { state.task = await request(`/tasks/${taskId}`) }, '已读取执行记录')
    onMounted(() => perform(async () => {
      await reload()
      if (programs.value.length) apply(await request(`/programs/${programs.value[0].id}`))
    }, '程序列表已读取'))
    return {
      state, stateNames, programSlots, program, options, dirty, history, selectProgram,
      newProgram, save, add, copyPoint, removePoint, movePoint, record, run, runPoint, loadHistory, inspectTask, editorMode,
      selectedPoint, currentPoint, canTeach, canRun, jointLimits, handValue, setHand,
    }
  },
})
