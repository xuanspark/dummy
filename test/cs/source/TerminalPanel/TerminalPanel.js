import { computed, defineComponent, ref, watch } from 'vue'
import { completeCommand, createCommandHistory, terminalEntries } from '../terminalCommands.mjs'

export default defineComponent({
  name: 'TerminalPanel',
  props: {
    bench: { type: Object, required: true },
  },
  setup({ bench }) {
    const command = ref('')
    const filter = ref('all')
    const history = createCommandHistory()
    const suggestions = ref([])
    const commandInput = ref(null)
    const output = ref(null)
    const following = ref(true)
    const state = bench.state
    const canSend = computed(() => state.status.connected && Boolean(command.value.trim())
      && (!state.busy || command.value.trim() === '!STOP'))
    const entries = computed(() => terminalEntries(state.logs))
    const displayLogs = computed(() => entries.value.filter(row =>
      filter.value === 'all' || (filter.value === 'error' ? row.level === 'error' : row.direction === filter.value)))

    function submitCommand() {
      if (!canSend.value) return
      const value = command.value.trim()
      history.push(value)
      command.value = ''
      suggestions.value = []
      commandInput.value?.focus()
      bench.command(value)
    }
    function moveHistory(step) {
      command.value = history.recall(step, command.value)
      suggestions.value = []
    }
    function complete(event) {
      const result = completeCommand(command.value, state.commands)
      if (!result.matches.length || event.shiftKey) return
      event.preventDefault()
      command.value = result.value
      suggestions.value = result.matches.length > 1 ? result.matches : []
    }
    function choose(item) {
      command.value = item.example || item.name
      suggestions.value = []
      commandInput.value?.focus()
    }
    function follow() {
      following.value = true
      output.value?.scrollTo({ top: 0 })
    }
    watch(filter, follow, { flush: 'post' })
    watch(() => displayLogs.value[0]?.id, () => {
      if (following.value) follow()
    }, { flush: 'post' })
    return {
      state, filter, command, commandInput, output, following, suggestions,
      canSend, displayLogs, submitCommand, moveHistory, complete, choose, follow,
    }
  },
})
