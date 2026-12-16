import { computed, defineComponent, reactive, ref, watch } from 'vue'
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
    const feedbackDialog = ref(null)
    const feedbackOffset = reactive({ x: 0, y: 0 })
    const dragState = { active: false, pointerId: null, startX: 0, startY: 0, originX: 0, originY: 0 }
    const feedbackMessage = computed(() => props.bench.state.error || props.bench.state.notice)

    watch(feedbackMessage, (message) => {
      if (!message) {
        feedbackOffset.x = 0
        feedbackOffset.y = 0
      }
    })

    function startFeedbackDrag(event) {
      if (event.target.closest('button')) return
      dragState.active = true
      dragState.pointerId = event.pointerId
      dragState.startX = event.clientX
      dragState.startY = event.clientY
      dragState.originX = feedbackOffset.x
      dragState.originY = feedbackOffset.y
      feedbackDialog.value?.setPointerCapture(event.pointerId)
    }

    function moveFeedbackDrag(event) {
      if (!dragState.active || event.pointerId !== dragState.pointerId) return
      feedbackOffset.x = dragState.originX + event.clientX - dragState.startX
      feedbackOffset.y = dragState.originY + event.clientY - dragState.startY
    }

    function stopFeedbackDrag(event) {
      if (event.pointerId === dragState.pointerId) dragState.active = false
    }

    return {
      status, fault, nodes, operation, feedbackDialog, feedbackOffset, dragState,
      startFeedbackDrag, moveFeedbackDrag, stopFeedbackDrag,
    }
  },
})
