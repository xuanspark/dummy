import { computed, defineComponent } from 'vue'
import { activeFault, nodeStates } from '../../diagnostics.mjs'
import Icon from '../../components/Icon.vue'

export default defineComponent({
  components: { Icon },
  props: { bench: { type: Object, required: true } },
  setup(props) {
    const status = computed(() => props.bench.state.status)
    const fault = computed(() => activeFault(status.value))
    const nodes = computed(() => nodeStates(status.value))
    const operation = computed(() => status.value.operation)
    const age = computed(() => Number.isFinite(status.value.status_age_ms) ? `${status.value.status_age_ms} ms` : '等待反馈')
    return { status, fault, nodes, operation, age }
  },
})
