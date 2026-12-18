const statusByCommand = {
  '!STOP': '急停',
  '!PAUSE': '暂停',
  '!RESUME': '工作',
}

export default {
  name: 'ConnectionToolbar',
  emits: ['feedback'],
  data() {
    return {
      baudRate: 115200,
      baudRates: [
        1200, 2400, 4800, 9600, 19200, 38400,
        57600, 115200, 230400, 460800, 921600,
      ],
      isConnected: false,
      isRefreshing: false,
      armStatus: '待机',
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
      this.$emit('feedback', {
        command,
        message: `${this.refreshAnnouncement}；连接状态与机械臂状态分别维护。`,
        tone: accepted ? 'success' : 'error',
      })
    },
    setArmStatus(command) {
      const response = this.isConnected
        ? (this.previewResponses[command] || 'OK ACCEPTED')
        : 'ERR NOT_CONNECTED'
      const accepted = this.applyCommandResponse(command, response)
      this.$emit('feedback', {
        command,
        message: `${this.refreshAnnouncement}；机械臂状态仅根据命令返回值更新。`,
        tone: accepted && command !== '!STOP' ? 'info' : 'error',
      })
    },
    applyCommandResponse(command, response) {
      if (!/^OK\b/i.test(response)) {
        this.refreshAnnouncement = `设备返回异常：${response}`
        return false
      }

      this.refreshAnnouncement = `设备返回：${response}`
      if (command === '#CONNECT') {
        this.isConnected = true
      } else if (command === '#DISCONNECT') {
        this.isConnected = false
        this.armStatus = '待机'
      } else if (statusByCommand[command]) {
        this.armStatus = statusByCommand[command]
      }

      return true
    },
  },
}
