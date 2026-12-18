export default {
  name: 'ConnectionToolbar',
  emits: ['connection-change', 'feedback'],
  data() {
    return {
      baudRate: 115200,
      isConnected: false,
      isRefreshing: false,
      armStatus: '待机',
      lastCommand: '',
      lastResponse: '',
      previewResponses: {
        '#CONNECT': 'OK CONNECTED',
        '#DISCONNECT': 'OK DISCONNECTED',
        '!STOP': 'OK STATE=ESTOP',
        '!PAUSE': 'OK STATE=PAUSED',
        '!RESUME': 'OK STATE=WORKING',
      },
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
      const command = this.isConnected ? '#DISCONNECT' : '#CONNECT'
      const response = this.previewResponses[command]
      const accepted = this.applyCommandResponse(command, response)
      this.refreshAnnouncement = accepted
        ? `设备返回：${response}`
        : `设备返回异常：${response}`
      this.$emit('connection-change', this.isConnected)
      this.$emit('feedback', {
        command,
        message: `${this.refreshAnnouncement}；连接状态与机械臂状态分别维护。`,
        tone: accepted ? 'success' : 'error',
      })
    },
    setArmStatus(status) {
      const commandByStatus = {
        急停: '!STOP',
        暂停: '!PAUSE',
        工作: '!RESUME',
      }
      const command = commandByStatus[status] || status
      const response = this.isConnected
        ? (this.previewResponses[command] || 'OK ACCEPTED')
        : 'ERR NOT_CONNECTED'
      const accepted = this.applyCommandResponse(command, response)
      this.refreshAnnouncement = accepted
        ? `设备返回：${response}`
        : `设备返回异常：${response}`
      this.$emit('feedback', {
        command,
        message: `${this.refreshAnnouncement}；机械臂状态仅根据命令返回值更新。`,
        tone: accepted ? (status === '急停' ? 'error' : 'info') : 'error',
      })
    },
    applyCommandResponse(command, response) {
      this.lastCommand = command
      this.lastResponse = response

      if (!/^OK\b/i.test(response)) {
        return false
      }

      if (command === '#CONNECT') {
        this.isConnected = true
        return true
      }

      if (command === '#DISCONNECT') {
        this.isConnected = false
        this.armStatus = '待机'
        return true
      }

      const statusByCommand = {
        '!STOP': '急停',
        '!PAUSE': '暂停',
        '!RESUME': '工作',
      }
      const nextStatus = statusByCommand[command]
      if (nextStatus) {
        this.armStatus = nextStatus
      }

      return true
    },
  },
}
