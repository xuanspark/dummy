import { defineComponent, onMounted, reactive, ref } from 'vue'
import Icon from '../../components/Icon.vue'
import { request } from '../../api.js'

export default defineComponent({
  components: { Icon },
  props: { bench: { type: Object, required: true } },
  setup(props) {
    const node = ref('all')
    const writeNode = ref(1)
    const limit = reactive({ parameter: 'ACC', value: 10 })
    const pid = reactive({ parameter: 'KP', value: 0 })
    const light = reactive({ mode: 11, color: '#4b8be9' })
    const current = ref(0.5)
    const settings = reactive({ edit_speed_limit: 5, record_interval_ms: 200, still_threshold_deg: 0.5 })
    const queries = [
      { name: '设备状态', command: '#STATUS', icon: 'grid' },
      { name: '关节位置', command: '#GETJPOS', icon: 'motion' },
      { name: '末端位姿', command: '#GETLPOS', icon: 'point' },
      { name: '当前速度', command: '#GETSPEED', icon: 'clock' },
      { name: '节点在线', command: '#ONLINE', icon: 'plug' },
      { name: '命令模式', command: '#GETCMDMODE', icon: 'terminal' },
    ]
    const maintenance = [
      { name: '零点标定', command: '!CALIBRATION', tone: 'warning' },
      { name: '手爪标零', command: '!HD_ZERO', tone: 'subtle' },
      { name: '设置偏移', command: '#OFFSET_J', tone: 'subtle' },
      { name: '重启节点', command: '#REBOOT', tone: 'danger' },
    ]
    const send = (command) => props.bench.command(command)
    function query(command) {
      return send(command + (command === '#ONLINE' && node.value !== 'all' ? ` ${node.value}` : ''))
    }
    function maintain(command) {
      return send(command + (['#OFFSET_J', '#REBOOT'].includes(command) ? ` ${writeNode.value}` : ''))
    }
    function setLight() {
      const rgb = light.color.slice(1).match(/.{2}/g).map(value => parseInt(value, 16))
      return send(`!RGB_CUSTOM ${rgb.join(' ')}`)
    }
    const save = () => props.bench.perform(() => request('/settings', 'PUT', { ...settings }), '示教偏好已保存')
    onMounted(async () => {
      try { Object.assign(settings, await request('/settings')) }
      catch (error) { props.bench.log(error.message, 'error') }
    })
    return { node, writeNode, limit, pid, light, current, settings, queries, maintenance, send, query, maintain, setLight, save }
  },
})
