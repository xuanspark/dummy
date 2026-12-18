import { computed, defineComponent, onActivated, onDeactivated, onMounted, reactive, ref } from 'vue'
import Icon from '../../components/Icon.vue'
import { jointLimits, newPoint, request, taskNames } from '../../api.js'

export default defineComponent({
  components: { Icon },
  props: { bench: { type: Object, required: true } },
  setup(props) {
    const programs = ref([])
    const program = reactive({ id: null, name: '示教程序 01', note: '', points: [], revision: null })
    const dirty = ref(false)
    const mode = ref('edit')
    let visible = true
    let awaitingSupport = false
    onActivated(() => { visible = true })
    onDeactivated(() => {
      visible = false
      if (awaitingSupport) props.bench.finishConfirm(false)
    })
    const includeHand = ref(true)
    const selected = ref(0)
    const options = reactive({ loops: 2, speed_scale: 1, start_index: 0 })
    const currentPoint = computed(() => program.points[selected.value])
    const progress = computed(() => {
      const controls = props.bench.controls.value
      if (controls.emergency || controls.pending || controls.paused) return props.bench.robotName.value
      return taskNames[props.bench.state.task?.state] || '等待执行'
    })
    const reload = async () => { programs.value = await request('/programs') }
    function apply(value) {
      Object.assign(program, value)
      selected.value = 0
      options.start_index = 0
      dirty.value = false
    }
    async function create() {
      if (dirty.value && !await props.bench.confirm('新建程序', '当前修改尚未保存，确认新建程序？')) return
      let count = programs.value.length + 1
      while (programs.value.some(item => item.name === `示教程序 ${String(count).padStart(2, '0')}`)) count += 1
      apply({ id: null, name: `示教程序 ${String(count).padStart(2, '0')}`, note: '', points: [], revision: null })
    }
    async function select(item) {
      if (dirty.value && !await props.bench.confirm('切换程序', '当前修改尚未保存，确认切换？')) return
      return props.bench.perform(async () => apply(await request(`/programs/${item.id}`)), '程序已载入')
    }
    async function removeProgram(item) {
      if (!item?.id || props.bench.state.busy) return
      if (!await props.bench.confirm('删除示教程序', `将删除“${item.name}”及其中的 ${item.point_count ?? '所有'} 个点位，是否继续？`)) return
      await props.bench.perform(async () => {
        await request(`/programs/${item.id}`, 'DELETE')
        await reload()
        if (program.id === item.id) {
          const next = programs.value[0]
          if (next) apply(await request(`/programs/${next.id}`))
          else apply({ id: null, name: '示教程序 01', note: '', points: [], revision: null })
        }
      }, '示教程序已删除')
    }
    async function saveData() {
      const body = { name: program.name, note: program.note, points: program.points, expected_revision: program.revision }
      const result = await request(program.id ? `/programs/${program.id}` : '/programs', program.id ? 'PUT' : 'POST', body)
      const previous = selected.value
      apply(result)
      selected.value = Math.min(previous, Math.max(0, program.points.length - 1))
      await reload()
      return result
    }
    const save = () => props.bench.perform(saveData, '程序与点位已保存')
    function add() {
      if (program.points.length >= 1000) return
      program.points.push(newPoint())
      selected.value = program.points.length - 1
      dirty.value = true
    }
    async function removePoint(index) {
      if (mode.value !== 'edit' || props.bench.state.busy) return
      if (!await props.bench.confirm('删除示教点位', `确定删除第 ${index + 1} 个点位吗？`)) return
      program.points.splice(index, 1)
      selected.value = Math.min(selected.value, Math.max(0, program.points.length - 1))
      dirty.value = true
    }
    function movePoint(index, offset) {
      if (mode.value !== 'edit' || props.bench.state.busy) return
      const target = index + offset
      if (target < 0 || target >= program.points.length) return
      const [point] = program.points.splice(index, 1)
      program.points.splice(target, 0, point)
      selected.value = target
      dirty.value = true
    }
    function changeHand(point, value) {
      point.hand_action = value === '' ? 'none' : 'percent'
      point.hand_percent = value === '' ? 0 : Number(value)
      dirty.value = true
    }
    const handValue = point => point.hand_action === 'none' ? '' : point.hand_action === 'open' ? 100 : point.hand_action === 'close' ? 0 : point.hand_percent
    const record = () => props.bench.perform(async () => {
      await saveData()
      apply(await request(`/programs/${program.id}/record?include_hand=${includeHand.value}`, 'POST'))
      selected.value = program.points.length - 1
      await reload()
    }, '采点已保存；手爪动作以该点记录为准')
    async function enter() {
      const bench = props.bench
      const result = await bench.perform(() => request('/teach/prepare', 'POST'), '已核验 HOME')
      if (!result?.ready || !visible || !bench.ready.value || mode.value !== 'drag') return
      const title = result.simulation ? '模拟已到 HOME' : '已到 HOME，请扶稳机械臂'
      const message = '请确认手爪空载并扶稳机械臂。确认后六轴和手爪都将失能，请持续托住机械臂，待进入拖动示教后再拖动。取消将保持使能。'
      awaitingSupport = true
      const accepted = await bench.confirm(title, message, '已扶稳，开始拖动示教')
      awaitingSupport = false
      if (!accepted || !visible || !bench.ready.value || mode.value !== 'drag' || bench.state.status.teaching) return
      return bench.perform(() => request('/teach/mode', 'POST', {
        enabled: true, supported_by_operator: true,
      }), '已进入拖动示教，停稳后记录点位')
    }
    async function finish() {
      if (!await props.bench.confirm('结束录入并休息', '已存点位会保留。请松手并清空运动区域，机械臂将退出示教、回 REST、闭合手爪并失能；这是独立收尾动作。')) return
      return props.bench.perform(async () => {
        let saveError
        try { await saveData() }
        catch (error) { saveError = error }
        if (props.bench.state.status.teaching) await request('/teach/mode', 'POST', { enabled: false })
        const result = await request('/device/command', 'POST', { command: '!CLOSE', confirmed: true })
        if (saveError) throw new Error(`设备已完成休息指令，但程序未能保存：${saveError.message}。当前编辑内容仍保留，请修正后保存。`)
        return result
      }, '录入结束，程序已保存；请以 REST 与失能回读为准')
    }
    async function run(point) {
      if (!await props.bench.confirm(point ? '单点回放' : '程序回放', '请确认已松手且运动区域安全。含手爪开度的程序需要先张开手爪建立参考；回放结束后可点击“结束并休息”。')) return
      return props.bench.perform(async () => {
        if (point) return request('/motion', 'POST', point)
        await saveData()
        return request(`/programs/${program.id}/run`, 'POST', options)
      }, '回放任务已提交')
    }
    function exportProgram() {
      const blob = new Blob([JSON.stringify({ name: program.name, note: program.note, points: program.points }, null, 2)], { type: 'application/json;charset=utf-8' })
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = `${program.name}.json`
      link.click()
      URL.revokeObjectURL(link.href)
    }
    async function importProgram(event) {
      const file = event.target.files?.[0]
      if (!file) return
      try {
        if (file.size > 2000000) throw new Error('程序文件不能超过 2 MB')
        const value = JSON.parse(await file.text())
        if (typeof value.name !== 'string' || !Array.isArray(value.points)) throw new Error('请选择工作台导出的 JSON 程序')
        if (dirty.value && !await props.bench.confirm('导入程序', '当前修改尚未保存，确认载入程序？')) return
        await props.bench.perform(async () => {
          const saved = await request('/programs', 'POST', { name: value.name, note: value.note || '', points: value.points })
          apply(saved)
          await reload()
        }, '程序已导入并保存，尚未执行')
      } catch (error) { props.bench.state.error = error.message }
      finally { event.target.value = '' }
    }
    onMounted(async () => {
      try {
        await reload()
        if (programs.value.length) apply(await request(`/programs/${programs.value[0].id}`))
      } catch (error) { props.bench.log(error.message, 'error') }
    })
    return { programs, program, dirty, mode, includeHand, selected, options, currentPoint, progress, jointLimits, create, select, removeProgram, save, add, removePoint, movePoint, changeHand, handValue, record, enter, finish, run, exportProgram, importProgram }
  },
})
