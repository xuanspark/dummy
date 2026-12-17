export default {
  name: 'ConnectionToolbar',
  emits: ['connection-change', 'feedback'],
  data() {
    return {
      baudRate: 115200,
      isConnected: false,
      isRefreshing: false,
      armStatus: '待机预览',
      refreshAnnouncement: '',
      refreshTimer: null,
    }
  },
  beforeUnmount() {
    window.clearTimeout(this.refreshTimer)
  },
  methods: {
    refreshPorts() {
      this.isRefreshing = true
      this.refreshAnnouncement = '端口刷新完成，未识别到设备。当前为本地预览。'
      this.$emit('feedback', {
        command: '刷新端口',
        message: this.refreshAnnouncement,
        tone: 'info',
      })
      window.clearTimeout(this.refreshTimer)
      this.refreshTimer = window.setTimeout(() => {
        this.isRefreshing = false
      }, 650)
    },
    toggleConnection() {
      this.isConnected = !this.isConnected
      this.refreshAnnouncement = this.isConnected
        ? '已切换到本地连接预览，未连接真实设备。'
        : '已断开本地连接预览。'
      this.$emit('connection-change', this.isConnected)
      this.$emit('feedback', {
        command: this.isConnected ? '#CONNECT' : '#DISCONNECT',
        message: this.refreshAnnouncement,
        tone: this.isConnected ? 'success' : 'info',
      })
    },
    setArmStatus(status) {
      this.armStatus = status
      this.refreshAnnouncement = `机械臂状态预览：${status}。未发送设备指令。`
      this.$emit('feedback', {
        command: status === '急停预览' ? '!STOP' : status === '已暂停' ? '!PAUSE' : '!RESUME',
        message: this.refreshAnnouncement,
        tone: status === '急停预览' ? 'error' : 'info',
      })
    },
  },
}
