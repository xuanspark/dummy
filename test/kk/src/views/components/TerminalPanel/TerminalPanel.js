const allowedTones = ['info', 'success', 'error', 'warn', 'test']

const allCommands = [
  '!START', '!HOME', '!RESET', '!CLOSE', '!STOP', '!PAUSE', '!RESUME',
  '!HD_EN', '!HD_DIS', '!HD_O', '!HD_C', '!HD_POS', '!HD_I', '!HD_ZERO',
  '!RGB_ON', '!RGB_OFF', '!RGB_MODE', '#GETJPOS', '#GETLPOS', '#GETSPEED',
  '#CMDMODE', '#GET_DCE', '#ONLINE', '#OFFSET_J', '#REBOOT', '#DCE_KP',
  '#DCE_KV', '#DCE_KI', '#DCE_KD', '#ACC_J', '#V_LIMIT_J', '#I_LIMIT_J',
]

export default {
  name: 'TerminalPanel',
  props: {
    logs: {
      type: Array,
      required: true,
    },
  },
  emits: ['clear', 'command'],
  data() {
    return {
      command: '',
      history: [],
      historyIndex: -1,
    }
  },
  computed: {
    displayLogs() {
      return [...this.logs].reverse()
    },
  },
  watch: {
    logs: {
      deep: true,
      handler() {
        this.scrollToTop()
      },
    },
  },
  mounted() {
    this.scrollToTop()
  },
  methods: {
    toneClass(tone) {
      return allowedTones.includes(tone) ? tone : 'info'
    },
    scrollToTop() {
      this.$nextTick(() => {
        const output = this.$refs.output
        if (output) {
          output.scrollTop = 0
        }
      })
    },
    submitCommand() {
      const value = this.command.trim()
      if (!value) {
        return
      }

      this.history = [...this.history.filter((item) => item !== value), value]
      this.historyIndex = this.history.length
      this.command = ''
      this.$emit('command', value)
      this.$nextTick(() => this.$refs.commandInput?.focus())
    },
    moveHistory(direction) {
      if (this.history.length === 0) {
        return
      }

      this.historyIndex = Math.max(
        0,
        Math.min(this.history.length, this.historyIndex + direction),
      )
      this.command = this.history[this.historyIndex] || ''
    },
    completeCommand() {
      const value = this.command.trim().toUpperCase()
      if (!value) {
        return
      }

      const matches = allCommands.filter((item) => item.startsWith(value))
      if (matches.length === 1) {
        this.command = matches[0]
        return
      }

      if (matches.length > 1) {
        const prefix = matches.reduce((common, item) => {
          let index = 0
          while (index < common.length && common[index] === item[index]) {
            index += 1
          }
          return common.slice(0, index)
        }, matches[0])
        this.command = prefix
      }
    },
  },
}
