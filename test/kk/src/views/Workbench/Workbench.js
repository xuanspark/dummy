import Teaching from '../Teaching/Teaching.vue'
import ConnectionToolbar from '../components/ConnectionToolbar/ConnectionToolbar.vue'

export default {
  name: 'Workbench',
  components: {
    Teaching,
    ConnectionToolbar,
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
