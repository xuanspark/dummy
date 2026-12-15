import { defineComponent, onMounted, reactive, ref } from 'vue'
import { request } from '../../api/client.js'
import { state, stateNames, perform, control } from '../../stores/workbench.js'

export default defineComponent({
  name: 'Teach',
  setup() {
    const programs = ref([])
    const selectedId = ref('')
    const program = reactive({ name: '', note: '', points: [], revision: null })
    const options = reactive({ loops: 1, speed_scale: 1, start_index: 0 })
    const dirty = ref(false)
    const history = ref([])
    const point = () => ({
      joints_deg: [0, 0, 90, 0, 0, 0], hand_action: 'none', hand_percent: 50,
      speed: 5, dwell_ms: 0, time_ms: 0, kind: 'edit', note: '',
    })
    const reload = async () => { programs.value = await request('/programs') }
    const apply = (value) => {
      Object.assign(program, value)
      selectedId.value = String(value.id)
      dirty.value = false
    }
    const load = () => perform(async () => {
      if (dirty.value && !window.confirm('当前修改尚未保存，确定重新载入程序吗？')) return
      if (selectedId.value) apply(await request(`/programs/${selectedId.value}`))
    }, '程序已读取')
    const newProgram = () => {
      if (dirty.value && !window.confirm('当前修改尚未保存，确定新建程序吗？')) return
      selectedId.value = ''
      Object.assign(program, { id: null, name: '', note: '', points: [], revision: null })
      dirty.value = false
      options.start_index = 0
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
    const add = () => { program.points.push(point()); dirty.value = true }
    const remove = (index) => { program.points.splice(index, 1); dirty.value = true }
    const copy = (index) => {
      const source = program.points[index]
      program.points.splice(index + 1, 0, { ...source, joints_deg: [...source.joints_deg] })
      dirty.value = true
    }
    const move = (index, offset) => {
      const target = index + offset
      if (target < 0 || target >= program.points.length) return
      const [item] = program.points.splice(index, 1)
      program.points.splice(target, 0, item)
      dirty.value = true
    }
    const executePoint = (value) => perform(() => request('/motion', 'POST', value), '单点执行已提交')
    const record = () => perform(async () => {
      await saveData()
      apply(await request(`/programs/${program.id}/record`, 'POST'))
    }, '当前位置已追加并保存')
    const teach = (enabled) => perform(() => request('/teach/mode', 'POST', { enabled }), enabled ? '已进入示教模式' : '已退出示教模式')
    const run = () => perform(async () => {
      await saveData()
      return request(`/programs/${program.id}/run`, 'POST', options)
    }, '程序已保存并提交执行')
    const loadHistory = () => perform(async () => { history.value = await request('/tasks') }, '执行记录已读取')
    const inspectTask = (taskId) => perform(async () => { state.task = await request(`/tasks/${taskId}`) }, '已读取执行记录')
    onMounted(() => perform(reload, '程序列表已读取'))
    return { state, stateNames, programs, selectedId, program, options, dirty, history, load, newProgram, save, add, remove, copy, move, executePoint, record, teach, run, control, loadHistory, inspectTask }
  },
})
