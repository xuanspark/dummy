import { computed, defineComponent, ref, watch } from 'vue'
import { completeCommand, createCommandHistory, terminalEntries } from '../terminalCommands.mjs'
import { controlAction } from '../commandPolicy.mjs'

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
    const canSend = computed(() => {
      const value = command.value.trim()
      if (!state.status.connected || !value) return false
      const action = controlAction(value)
      if (action === 'stop') return true
      return !bench.controlBusy.value && (Boolean(action) || !state.busy)
    })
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
    async function copySelectedText() {
      const selected = window.getSelection()?.toString() || ''
      if (!selected.trim()) return
      try {
        if (!navigator.clipboard?.writeText) throw new Error('clipboard_unavailable')
        await navigator.clipboard.writeText(selected)
      } catch {
        const helper = document.createElement('textarea')
        helper.value = selected
        helper.setAttribute('readonly', '')
        helper.style.position = 'fixed'
        helper.style.opacity = '0'
        document.body.appendChild(helper)
        helper.select()
        document.execCommand('copy')
        helper.remove()
      }
    }
    async function pasteIntoCommand() {
      const input = commandInput.value
      const start = input?.selectionStart ?? command.value.length
      const end = input?.selectionEnd ?? start
      let value = ''
      try {
        if (navigator.clipboard?.readText) value = await navigator.clipboard.readText()
      } catch {
        value = ''
      }
      if (!value && input) {
        input.focus()
        try {
          if (document.execCommand('paste')) value = input.value.slice(start, input.value.length - command.value.length + end)
        } catch {
          value = ''
        }
      }
      if (!value) return
      command.value = command.value.slice(0, start) + value + command.value.slice(end)
      suggestions.value = []
      requestAnimationFrame(() => {
        commandInput.value?.focus()
        const cursor = start + value.length
        commandInput.value?.setSelectionRange(cursor, cursor)
      })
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
      copySelectedText, pasteIntoCommand,
    }
  },
})
