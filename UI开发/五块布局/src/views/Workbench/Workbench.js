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
      pages: {
        motion: '运动控制',
        teaching: '示教控制',
      },
      activePage: 'motion',
      feedbackLogs: [],
      feedbackId: 0,
    }
  },
  methods: {
    handleFeedback(entry) {
      this.feedbackLogs.push({
        id: ++this.feedbackId,
        time: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
        command: entry.command || '',
        message: entry.message || '本地预览已完成。',
        tone: entry.tone || 'info',
      })
    },
    handleTerminalCommand(command) {
      this.handleFeedback({
        command,
        message: `本地预览已记录命令：${command}`,
      })
    },
  },
}
