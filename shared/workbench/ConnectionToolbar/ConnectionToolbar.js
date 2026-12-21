import { computed, defineComponent } from 'vue'

export default defineComponent({
  name: 'ConnectionToolbar',
  props: {
    bench: {
      type: Object,
      required: true,
    },
  },
  setup({ bench }) {
    const baudRates = [
      1200, 2400, 4800, 9600, 19200, 38400,
      57600, 115200, 230400, 460800, 921600,
    ]
    const emptyLabel = computed(() => bench.portIssue.value?.label)
    const port = computed(() => bench.portIssue.value ? null : bench.connection.ports[0])
    const portLabel = computed(() => port.value?.device
      .replace(/^\/dev\/tty(?=(?:ACM|USB)\d+$)/i, '')
      .replace(/^\/dev\//, ''))
    const portTitle = computed(() => {
      const item = port.value
      if (!item) return bench.portIssue.value?.title
      return item.description && item.description !== 'n/a'
        ? item.device + ' · ' + item.description : item.device
    })
    const connected = computed(() => bench.state.status.connected === true)
    // 连接成功不等于已使能。只按设备回传状态显示，按钮点击不预设结果。
    const robotState = computed(() => {
      const status = bench.state.status
      if (!connected.value) return '离线'
      if (bench.controls.value.emergency) return '急停'
      if (status.fault && !['none', 'unknown'].includes(status.fault)) return '故障'
      if (status.requires_review) return '待核对'
      if (bench.controls.value.pending) return '暂停中'
      if (bench.controls.value.paused) return '暂停'
      if (status.teaching || status.active_task_id || status.active) return '工作'
      if (status.enabled === true) return '使能'
      return status.enabled === false ? '失能' : '待机'
    })
    return { baudRates, port, portLabel, portTitle, emptyLabel, policy: bench.connectionControls, connected, robotState }
  },
})
