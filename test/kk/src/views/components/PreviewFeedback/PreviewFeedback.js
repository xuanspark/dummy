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
  emits: ['clear'],
  methods: {
    toneClass(tone) {
      return allowedTones.includes(tone) ? tone : 'info'
    },
  },
}
