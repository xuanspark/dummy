import Teaching from '../Teaching/Teaching.vue'
import ConnectionToolbar from '../components/ConnectionToolbar/ConnectionToolbar.vue'
import JointSliderPanel from '../components/JointSliderPanel/JointSliderPanel.vue'
import MotionCommandLayout from '../components/MotionCommandLayout/MotionCommandLayout.vue'
import TerminalPanel from '../components/TerminalPanel/TerminalPanel.vue'

export default {
  name: 'Workbench',
  components: {
    Teaching,
    ConnectionToolbar,
    JointSliderPanel,
    MotionCommandLayout,
    TerminalPanel,
  },
  data() {
    return {
      activePage: 'motion',
      isConnected: false,
      feedback: {
        command: '',
        message: '等待本地预览命令。',
        tone: 'info',
      },
      feedbackLogs: [],
      feedbackId: 0,
    }
  },
  methods: {
    setActivePage(page) {
      this.activePage = page
    },
    handleFeedback(entry) {
      const item = {
        id: ++this.feedbackId,
        time: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
        command: entry.command || '',
        message: entry.message || '本地预览已完成。',
        tone: entry.tone || 'info',
      }
      this.feedback = item
      this.feedbackLogs.push(item)
    },
    clearFeedback() {
      this.feedbackLogs = []
      this.feedback = {
        command: '',
        message: '终端已清空，等待本地预览命令。',
        tone: 'info',
      }
    },
    handleTerminalCommand(command) {
      this.handleFeedback({
        command,
        message: `本地预览已记录命令：${command}`,
        tone: 'info',
      })
    },
  },
}
