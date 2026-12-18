import './Teaching.css'

const createPoint = (id) => ({
  id,
  joints: [0, 0, 90, 0, 0, 0],
  hand: 0,
  dwell: 0,
  speed: 5,
})

const makeProgram = (id, count = 1) => ({
  id,
  name: `示教${id}`,
  note: '',
  points: Array.from({ length: count }, (_, index) => createPoint(index + 1)),
  nextPointId: count + 1,
  playback: { loops: 1, speed: 1, start: 0 },
  dirty: false,
})

export default {
  name: 'Teaching',
  data() {
    return {
      mode: 'edit',
      teaching: false,
      activeProgram: 0,
      nextProgramId: 4,
      selectedPoint: 0,
      playbackMessage: '',
      programs: [makeProgram(1), makeProgram(2, 4), makeProgram(3, 8)],
    }
  },
  computed: {
    currentProgram() {
      return this.programs[this.activeProgram]
    },
    points() {
      return this.currentProgram?.points ?? []
    },
    playback() {
      return this.currentProgram?.playback
    },
    currentPoint() {
      return this.points[this.selectedPoint] || this.points[0]
    },
    statusMessage() {
      if (this.playbackMessage) return this.playbackMessage
      if (!this.currentProgram) return ''
      const status = this.currentProgram.dirty ? '未保存' : '已保存'
      return `${status} ${this.points.length} 个点位`
    },
  },
  methods: {
    formatIndex(index) {
      return String(index + 1).padStart(2, '0')
    },
    createProgram() {
      this.programs.push(makeProgram(this.nextProgramId++))
      this.selectProgram(this.programs.length - 1)
      this.markEdited()
    },
    selectProgram(index) {
      this.activeProgram = index
      this.selectedPoint = 0
      this.playbackMessage = ''
      if (!this.currentProgram) {
        this.teaching = false
        this.mode = 'edit'
        return
      }
      this.$nextTick(() => {
        this.$refs.programList?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' })
      })
    },
    removeProgram() {
      if (!this.currentProgram) return
      this.programs.splice(this.activeProgram, 1)
      this.selectProgram(Math.min(this.activeProgram, this.programs.length - 1))
      this.playbackMessage = '已删除示教程序'
    },
    importProgram() {
      this.playbackMessage = '等待导入文件'
    },
    exportProgram() {
      this.playbackMessage = '已生成预览程序'
    },
    toggleTeaching() {
      this.teaching = !this.teaching
      this.playbackMessage = this.teaching ? '已进入示教' : '已退出示教'
    },
    setMode(mode) {
      if (!this.teaching) return
      this.mode = mode
      this.playbackMessage = mode === 'drag' ? '拖动示教中' : '编辑示教中'
    },
    markEdited() {
      if (!this.currentProgram) return
      this.currentProgram.dirty = true
      this.playbackMessage = ''
    },
    addPoint() {
      this.points.push(createPoint(this.currentProgram.nextPointId++))
      this.selectedPoint = this.points.length - 1
      this.markEdited()
    },
    copyPoint(index) {
      const source = this.points[index]
      this.points.splice(index + 1, 0, { ...source, id: this.currentProgram.nextPointId++, joints: [...source.joints] })
      this.selectedPoint = index + 1
      this.markEdited()
    },
    removePoint(index) {
      if (this.points.length <= 1) return
      this.points.splice(index, 1)
      this.selectedPoint = Math.min(index, this.points.length - 1)
      this.markEdited()
    },
    saveProgram() {
      if (!this.teaching) return
      this.currentProgram.dirty = false
      this.playbackMessage = ''
    },
    finishTeaching() {
      if (!this.teaching) return
      this.teaching = false
      this.playbackMessage = '已结束并休息'
    },
    runPoint() {
      this.playbackMessage = '正在执行点位'
    },
    runProgram() {
      if (!this.teaching) return
      this.playbackMessage = `回放 ${this.playback.loops} 次`
    },
  },
}
