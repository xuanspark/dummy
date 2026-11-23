import { computed, defineComponent, type PropType } from 'vue'
import type { TeachPoint } from '@/api/client'

export default defineComponent({
  name: 'TeachPointTable',
  props: {
    points: { type: Array as PropType<TeachPoint[]>, required: true },
    selectedSeqs: { type: Array as PropType<number[]>, required: true },
    activeSeq: { type: Number as PropType<number | null>, default: null },
    pointErrors: { type: Function as PropType<(point: TeachPoint) => string[]>, required: true },
  },
  emits: ['update:selectedSeqs', 'update-point', 'insert', 'delete', 'duplicate', 'move-up', 'move-down', 'set-speed'],
  setup(props, { emit }) {
    const selected = computed({
      get: () => props.selectedSeqs,
      set: (value: number[]) => emit('update:selectedSeqs', value),
    })

    function update(point: TeachPoint, field: keyof TeachPoint, value: unknown) {
      emit('update-point', point.seq - 1, { [field]: value })
    }

    function handLabel(point: TeachPoint) {
      if (point.hand_action === 'open') return '张开'
      if (point.hand_action === 'close') return '闭合'
      if (point.hand_action === 'percent') return `开度 ${point.hand_percent ?? 0}%`
      return '不动作'
    }

    function kindLabel(kind: TeachPoint['kind']) {
      return ({ edit: '编辑记录', manual: '手动记录', move: '运动点', still_start: '静止开始', still_end: '静止结束' } as Record<string, string>)[kind]
    }

    return { selected, update, handLabel, kindLabel }
  },
})
