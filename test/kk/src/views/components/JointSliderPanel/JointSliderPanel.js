export default {
  name: 'JointSliderPanel',
  emits: ['feedback'],
  data() {
    return {
      joints: [
        { index: 1, min: -170, max: 170, value: 0, unit: '°' },
        { index: 2, min: -75, max: 90, value: 0, unit: '°' },
        { index: 3, min: 35, max: 180, value: 90, unit: '°' },
        { index: 4, min: -180, max: 180, value: 0, unit: '°' },
        { index: 5, min: -100, max: 100, value: 0, unit: '°' },
        { index: 6, min: -180, max: 180, value: 0, unit: '°' },
        { index: 7, min: 0, max: 100, value: 0, unit: '%' },
      ],
    }
  },
  methods: {
    formatValue(joint) {
      return Number(joint.value).toFixed(joint.index === 7 ? 0 : 1)
    },
    preview(joint) {
      this.$emit('feedback', {
        command: 'J' + joint.index + ' ' + this.formatValue(joint) + joint.unit,
        message: 'J' + joint.index + ' 已调整至 ' + this.formatValue(joint) + joint.unit + '；当前为本地预览，未发送真实设备指令。',
        tone: 'info',
      })
    },
  },
}
