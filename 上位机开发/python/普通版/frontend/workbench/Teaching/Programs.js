import { computed, nextTick, onMounted, ref } from 'vue'
import { newPoint, request } from '../api.js'

function programData({ name, note, points, playback, program_speed }) {
  const speed = Number(playback?.program_speed ?? program_speed ?? 0)
  return {
    name: name.trim(),
    note: note || '',
    program_speed: speed,
    points: points.map(point => ({
      ...point,
      speed: Number(point.speed ?? 5),
      dwell_ms: 0,
    })),
  }
}

export function usePrograms(bench) {
  const programs = ref([])
  const programList = ref(null)
  const activeProgram = ref(-1)
  const selectedPoint = ref(0)
  const loading = ref(false)
  const busy = computed(() => loading.value || bench.state.busy)
  const currentProgram = computed(() => programs.value[activeProgram.value])
  const points = computed(() => currentProgram.value?.points || [])
  const playback = computed(() => currentProgram.value?.playback)
  const currentPoint = computed(() => points.value[selectedPoint.value])
  const locked = computed(() => {
    const status = bench.state.status
    return currentProgram.value?.id != null && (status.active_task_id || status.active || status.queue)
  })
  const canDelete = computed(() => Boolean(currentProgram.value && !busy.value && !locked.value))
  const deleteHint = computed(() => {
    if (!currentProgram.value) return '暂无可删除的程序'
    if (locked.value) return '请先结束当前任务，再删除已保存的程序'
    return `删除当前程序：${currentProgram.value.name}`
  })
  let nextKey = 0

  function makeRow(value) {
    const storedPlayback = value.playback || {}
    const rowPlayback = {
      loops: 1,
      start_index: 0,
      program_speed: value.program_speed ?? 0,
      ...storedPlayback,
    }
    return {
      ...value,
      key: ++nextKey,
      playback: rowPlayback,
      dirty: value.id == null,
    }
  }

  function focus(index) {
    activeProgram.value = index
    selectedPoint.value = 0
    nextTick(() => {
      programList.value?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' })
    })
  }

  // 列表接口只返回元信息；已修改的草稿留在原行，切换程序不丢失。
  async function load(index) {
    const row = programs.value[index]
    if (!row) return focus(-1)
    if (row.id != null && !row.dirty) {
      const saved = await request(`/programs/${row.id}`)
      Object.assign(row, saved, { dirty: false })
      row.playback.program_speed = saved.program_speed ?? row.playback.program_speed ?? 0
      row.playback.start_index = Math.min(row.playback.start_index, Math.max(0, row.points.length - 1))
    }
    focus(index)
  }

  onMounted(async () => {
    loading.value = true
    try {
      programs.value = (await request('/programs')).map(makeRow)
      await load(0)
    } catch (error) {
      bench.log(`读取示教程序失败：${error.message}`, 'error')
    } finally {
      loading.value = false
    }
  })

  function createProgram() {
    if (busy.value) return
    let number = 1
    while (programs.value.some(item => item.name === `示教${number}`)) number++
    programs.value.push(makeRow({ name: `示教${number}`, note: '', points: [newPoint()] }))
    focus(programs.value.length - 1)
  }

  async function selectProgram(index) {
    if (busy.value || index === activeProgram.value) return
    loading.value = true
    try {
      await load(index)
    } catch (error) {
      bench.log(`读取示教程序失败：${error.message}`, 'error')
    } finally {
      loading.value = false
    }
  }

  async function removeProgram() {
    const row = currentProgram.value
    if (!canDelete.value) return
    if (!await bench.confirm('删除示教程序', `确认删除“${row.name}”及其 ${row.points.length} 个点位？`, '删除', '我确认删除该示教程序')) return
    if (!canDelete.value || row !== currentProgram.value) return
    await bench.perform(async () => {
      if (row.id != null) await request(`/programs/${row.id}`, 'DELETE')
      const index = activeProgram.value
      programs.value.splice(index, 1)
      focus(-1)
      await load(Math.min(index, programs.value.length - 1))
    })
  }

  async function saveData() {
    const row = currentProgram.value
    const body = programData(row)
    if (!body.name) throw new Error('请输入程序名称')
    const saved = row.id == null
      ? await request('/programs', 'POST', body)
      : await request(`/programs/${row.id}`, 'PUT', { ...body, expected_revision: row.revision })
    Object.assign(row, saved, { dirty: false })
    row.playback.program_speed = saved.program_speed ?? body.program_speed
    return saved
  }

  function saveProgram() {
    if (busy.value || !currentProgram.value) return
    return bench.perform(saveData)
  }

  function markEdited() {
    if (currentProgram.value) currentProgram.value.dirty = true
  }

  async function importProgram(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || busy.value) return
    await bench.perform(async () => {
      if (file.size > 2000000) throw new Error('程序文件不能超过 2 MB')
      const value = JSON.parse(await file.text())
      if (typeof value?.name !== 'string' || !Array.isArray(value.points)) {
        throw new Error('请选择工作台导出的 JSON 程序')
      }
      const saved = await request('/programs', 'POST', programData(value))
      programs.value.push(makeRow(saved))
      focus(programs.value.length - 1)
    })
  }

  function exportProgram() {
    if (!currentProgram.value || busy.value) return
    const program = programData(currentProgram.value)
    const file = new Blob([JSON.stringify(program, null, 2)], { type: 'application/json;charset=utf-8' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(file)
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '')
    link.download = `示教-${stamp}.json`
    link.click()
    URL.revokeObjectURL(link.href)
  }

  return {
    programs, programList, activeProgram, selectedPoint, loading, busy,
    currentProgram, currentPoint, points, playback, canDelete, deleteHint,
    createProgram, selectProgram, removeProgram, saveData, saveProgram,
    markEdited, importProgram, exportProgram,
  }
}
