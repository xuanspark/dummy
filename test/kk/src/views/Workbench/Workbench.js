import Teaching from '../Teaching/Teaching.vue'
import ConnectionToolbar from '../components/ConnectionToolbar/ConnectionToolbar.vue'
import MotionCommandLayout from '../components/MotionCommandLayout/MotionCommandLayout.vue'

export default {
  name: 'Workbench',
  components: {
    Teaching,
    ConnectionToolbar,
    MotionCommandLayout,
  },
  data() {
    return {
      activePage: 'motion',
    }
  },
  methods: {
    setActivePage(page) {
      this.activePage = page
    },
  },
}
