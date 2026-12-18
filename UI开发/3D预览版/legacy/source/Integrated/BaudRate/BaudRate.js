import { defineComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

export default defineComponent({
  props: {
    modelValue: { type: [Number, String], default: 115200 },
    disabled: { type: Boolean, default: false },
  },
  emits: ['update:modelValue'],
  setup(props, { emit }) {
    const rates = [1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200, 230400, 460800, 921600]
    const root = ref(null)
    const input = ref(null)
    const expanded = ref(false)
    const highlighted = ref(0)

    function closeOutside(event) {
      if (!root.value?.contains(event.target)) expanded.value = false
    }

    async function reveal() {
      if (props.disabled) return
      expanded.value = true
      highlighted.value = Math.max(0, rates.indexOf(Number(props.modelValue)))
      await nextTick()
      root.value?.querySelector('[data-highlighted="true"]')?.scrollIntoView({ block: 'nearest' })
    }

    function toggle() {
      if (expanded.value) expanded.value = false
      else reveal()
      input.value?.focus()
    }

    function select(rate) {
      emit('update:modelValue', rate)
      expanded.value = false
      input.value?.focus()
    }

    async function move(step) {
      if (!expanded.value) return reveal()
      highlighted.value = (highlighted.value + step + rates.length) % rates.length
      await nextTick()
      root.value?.querySelector('[data-highlighted="true"]')?.scrollIntoView({ block: 'nearest' })
    }

    function confirmSelection() {
      if (expanded.value) select(rates[highlighted.value])
    }

    function update(event) {
      emit('update:modelValue', event.target.value)
      expanded.value = false
    }

    function leave(event) {
      if (!root.value?.contains(event.relatedTarget)) expanded.value = false
    }

    watch(() => props.disabled, value => { if (value) expanded.value = false })
    onMounted(() => document.addEventListener('pointerdown', closeOutside))
    onBeforeUnmount(() => document.removeEventListener('pointerdown', closeOutside))
    return { rates, root, input, expanded, highlighted, toggle, select, move, confirmSelection, update, leave }
  },
})
