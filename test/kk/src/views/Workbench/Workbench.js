import Teaching from '../Teaching/Teaching.vue'

export default {
  name: 'Workbench',
  components: {
    Teaching,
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
