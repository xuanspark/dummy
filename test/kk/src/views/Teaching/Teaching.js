import './Teaching.css'

const createPoint = (id) => ({
  id,
  joints: [0, 0, 90, 0, 0, 0],
  hand: 0,
  dwell: 0,
  speed: 5,
})

export default {
  name: 'Teaching',
  data() {
    return {
      mode: 'edit',
      teaching: false,
      dirty: false,
      activeProgram: 0,
      selectedPoint: 0,
      programName: '示教1',
      note: '',
      nextPointId: 2,
      playback: { loops: 1, speed: 1, start: 0 },
      playbackMessage: '等待操作',
      programs: [
        { id: 1, name: '示教1', points: 1 },
        { id: 2, name: '示教2', points: 4 },
        { id: 3, name: '示教3', points: 8 },
      ],
      points: [createPoint(1)],
    }
  },
  computed: {
    currentPoint() {
      return this.points[this.selectedPoint] || this.points[0]
    },
  },
  methods: {
    createProgram() {
      const next = this.programs.length + 1
      this.programs.push({ id: Date.now(), name: `示教${next}`, points: 1 })
      this.selectProgram(this.programs.length - 1)
    },
    selectProgram(index) {
      this.activeProgram = index
      this.programName = this.programs[index].name
      this.points = [createPoint(1)]
      this.selectedPoint = 0
      this.dirty = false
    },
    removeProgram(index) {
      if (this.programs.length <= 1) {
        this.playbackMessage = '至少保留一个示教程序'
        return
      }

      const wasActive = index === this.activeProgram
      this.programs.splice(index, 1)

      if (index < this.activeProgram) {
        this.activeProgram -= 1
      }

      if (wasActive) {
        this.activeProgram = Math.min(index, this.programs.length - 1)
        this.selectProgram(this.activeProgram)
      }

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
      this.playbackMessage = this.teaching ? '拖动示教中' : '已退出示教'
    },
    addPoint() {
      this.points.push(createPoint(this.nextPointId))
      this.nextPointId += 1
      this.selectedPoint = this.points.length - 1
      this.dirty = true
    },
    copyPoint(index) {
      const source = this.points[index]
      this.points.splice(index + 1, 0, { ...source, id: this.nextPointId, joints: [...source.joints] })
      this.nextPointId += 1
      this.selectedPoint = index + 1
      this.dirty = true
    },
    removePoint(index) {
      if (this.points.length <= 1) return
      this.points.splice(index, 1)
      this.selectedPoint = Math.min(index, this.points.length - 1)
      this.dirty = true
    },
    saveProgram() {
      this.dirty = false
      this.playbackMessage = '程序已保存'
    },
    finishTeaching() {
      this.teaching = false
      this.playbackMessage = '已结束并休息'
    },
    runPoint() {
      this.playbackMessage = '正在执行点位'
    },
    runProgram() {
      this.playbackMessage = `回放 ${this.playback.loops} 次`
    },
  },
}
