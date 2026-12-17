const nodes = [1, 2, 3, 4, 5, 6, 7]

export default {
  name: 'MotionCommandLayout',
  props: {
    connected: { type: Boolean, default: false },
  },
  emits: ['feedback'],
  data() {
    return {
      nodes,
      commandMode: 1,
      commandModes: [
        { value: 1, label: '顺序点位' },
        { value: 2, label: '可中断点位' },
        { value: 3, label: '连续轨迹' },
        { value: 4, label: '电机调参' },
      ],
      statusCommands: [
        { label: '系统状态', command: '#STATUS' },
        { label: '关节位置', command: '#GETJPOS' },
        { label: '笛卡尔位姿', command: '#GETLPOS' },
        { label: '当前速度', command: '#GETSPEED' },
        { label: '命令模式', command: '#GETCMDMODE' },
      ],
      offsetNode: 'all',
      rebootNode: 0,
      handCurrent: 0.5,
      limitNode: 1,
      limitValues: { acc: 10, speed: 5, current: 0.5 },
      pidValues: { kp: 30, ki: 0, kd: 20, kv: 0 },
      queryNode: '',
      rgbMode: 11,
      rgb: { r: 80, g: 200, b: 120 },
    }
  },
  methods: {
    sendFeedback(command, message, tone = 'success') {
      this.$emit('feedback', {
        command,
        message: message + '；当前为本地预览，未发送真实设备指令。',
        tone,
      })
    },
    reject(command, message) {
      this.sendFeedback(command, message, 'error')
    },
    run(command, label) {
      this.sendFeedback(command, label + '已执行')
    },
    setCommandMode() {
      this.run('#CMDMODE ' + this.commandMode, '命令模式设置')
    },
    setHandCurrent() {
      if (!Number.isFinite(this.handCurrent) || this.handCurrent <= 0 || this.handCurrent > 2) {
        this.reject('!HD_I', '手爪电流必须大于 0 且不超过 2 A')
        return
      }
      this.run('!HD_I ' + this.handCurrent, '手爪电流设置')
    },
    setLimits() {
      const values = [this.limitValues.acc, this.limitValues.speed, this.limitValues.current]
      const valid = Number.isFinite(values[0]) && values[0] >= 1 / 51200 && values[0] <= 1000
        && Number.isFinite(values[1]) && values[1] >= 0 && values[1] <= 30
        && Number.isFinite(values[2]) && values[2] >= 0.001 && values[2] <= 3.3
      if (!valid) {
        this.reject('#SETLIMIT', '运动限制范围为 ACC 0.001～1000、SPEED 0～30、CURRENT 0.001～3.3')
        return
      }
      this.run('#SETLIMIT ' + this.limitNode + ' ' + values.join(' '), '运动限制写入')
    },
    setPid() {
      const values = [this.pidValues.kp, this.pidValues.ki, this.pidValues.kd, this.pidValues.kv]
      if (!values.every((value) => Number.isFinite(value) && value >= 0 && value <= 2147483647)) {
        this.reject('#SETPID', 'PID 参数必须为 0～2147483647 的数值')
        return
      }
      this.run('#SETPID ' + this.limitNode + ' ' + values.join(' '), 'PID 参数写入')
    },
    setRgb() {
      const values = [this.rgb.r, this.rgb.g, this.rgb.b]
      if (!values.every((value) => Number.isInteger(value) && value >= 0 && value <= 255)) {
        this.reject('!RGB_CUSTOM', 'RGB 数值必须是 0～255 的整数')
        return
      }
      this.run('!RGB_CUSTOM ' + values.join(' '), '自定义灯光设置')
    },
  },
}
