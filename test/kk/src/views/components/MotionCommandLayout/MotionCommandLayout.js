import NodeSelect from './NodeSelect.vue'

const nodes = [1, 2, 3, 4, 5, 6, 7]

export default {
  name: 'MotionCommandLayout',
  components: { NodeSelect },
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
        { label: '查询命令模式', command: '#GETCMDMODE' },
      ],
      armCommands: [
        { command: '!START', label: '启动', action: '启动机械臂', tone: 'success' },
        { command: '!CLOSE', label: '休息', action: '休息并失能', tone: 'danger' },
        { command: '!HOME', label: '工作姿态' },
        { command: '!RESET', label: '回零姿态' },
        { command: '!HD_EN', label: '手爪使能', action: '使能手爪' },
        { command: '!HD_DIS', label: '手爪失能', action: '失能手爪' },
      ],
      offsetNode: 'all',
      rebootNode: 'all',
      handCurrent: 0.5,
      limitNode: 'all',
      pidNode: 'all',
      limitValues: { acc: 10, speed: 5, current: 0.5 },
      pidValues: { kp: 30, ki: 0, kd: 20, kv: 0 },
      limitQuery: { node: 'all', parameter: '' },
      pidQuery: { node: 'all', parameter: '' },
      onlineNode: 'all',
      rgbMode: 11,
      rgbModes: [
        { value: 0, label: '关闭' },
        { value: 1, label: '红色' },
        { value: 2, label: '橙色' },
        { value: 3, label: '黄色' },
        { value: 4, label: '绿色' },
        { value: 5, label: '青色' },
        { value: 6, label: '蓝色' },
        { value: 7, label: '紫色' },
        { value: 8, label: '自定义' },
        { value: 9, label: '彩虹' },
        { value: 10, label: '呼吸灯' },
        { value: 11, label: '自动模式' },
      ],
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
    runForNodes(command, selection, parameters, label) {
      const targets = selection === 'all' ? nodes : [Number(selection)]
      targets.forEach((node, index) => {
        this.sendFeedback(
          command + ' ' + node + ' ' + parameters,
          label + ' ' + (index + 1) + '/' + targets.length + ' 已预览',
        )
      })
    },
    setCommandMode() {
      this.run('#CMDMODE ' + this.commandMode, '命令模式设置')
    },
    setHandCurrent() {
      if (!Number.isFinite(this.handCurrent) || this.handCurrent < 0.01 || this.handCurrent > 2) {
        this.reject('!HD_I', '手爪电流必须为 0.01～2 A')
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
        this.reject('#SETLIMIT', '运动限制范围为 ACC 0.00001953125～1000、SPD 0～30、CUR 0.001～3.3')
        return
      }
      this.runForNodes('#SETLIMIT', this.limitNode, values.join(' '), '运动限制写入')
    },
    setPid() {
      const values = [this.pidValues.kp, this.pidValues.ki, this.pidValues.kd, this.pidValues.kv]
      if (!values.every((value) => Number.isInteger(value) && value >= 0 && value <= 2147483647)) {
        this.reject('#SETPID', 'PID 参数必须为 0～2147483647 的整数')
        return
      }
      this.runForNodes('#SETPID', this.pidNode, values.join(' '), 'PID 参数写入')
    },
    queryParameter(command, values) {
      const label = command === '#GETLIMIT' ? '查询运动限制' : '查询 PID'
      if (!values.parameter) {
        this.run(command + ' ' + values.node, label)
        return
      }
      this.runForNodes(command, values.node, values.parameter, label)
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
