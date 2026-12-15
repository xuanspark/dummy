import { defineComponent } from 'vue'

export default defineComponent({
  name: 'ControlToolbar',
  props: {
    status: { type: Object, required: true },
    endpoint: { type: String, required: true },
    baudRate: { type: String, required: true },
  },
  emits: ['update:endpoint', 'update:baud-rate', 'command'],
  setup(props, { emit }) {
    const send = (command) => emit('command', command)
    return { send }
  },
})
