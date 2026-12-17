const allowedTones = ['info', 'success', 'error']

export default {
  name: 'PreviewFeedback',
  props: {
    feedback: {
      type: Object,
      required: true,
    },
    logs: {
      type: Array,
      required: true,
    },
  },
  computed: {
    displayLogs() {
      return [...this.logs].reverse()
    },
  },
  emits: ['clear'],
  methods: {
    toneClass(tone) {
      return allowedTones.includes(tone) ? tone : 'info'
    },
  },
}
