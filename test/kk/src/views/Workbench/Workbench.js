import Teaching from '../Teaching/Teaching.vue'
import ConnectionToolbar from '../components/ConnectionToolbar/ConnectionToolbar.vue'
import JointSliderPanel from '../components/JointSliderPanel/JointSliderPanel.vue'
import MotionCommandLayout from '../components/MotionCommandLayout/MotionCommandLayout.vue'
import PreviewFeedback from '../components/PreviewFeedback/PreviewFeedback.vue'

export default {
  name: 'Workbench',
  components: {
    Teaching,
    ConnectionToolbar,
    JointSliderPanel,
    MotionCommandLayout,
    PreviewFeedback,
  },
  data() {
    return {
      activePage: 'motion',
      isConnected: false,
      feedback: {
        command: '',
        message: '等待操作；当前仅显示本地预览反馈。',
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
        message: '操作记录已清空，等待下一次本地预览操作。',
        tone: 'info',
      }
    },
  },
}
