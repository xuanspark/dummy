import { defineComponent, onMounted, reactive, ref } from 'vue'
import { request } from '../../api/client.js'
import { state, perform, logMessage } from '../../stores/workbench.js'

export default defineComponent({
  name: 'BasicSettings',
  props: { executeCommand: { type: Function, required: true } },
  setup(props) {
    const onlineNode = ref('')
    const offsetNode = ref(1)
    const rebootNode = ref(0)
    const handCurrent = ref(0.5)
    const limitParameters = ['ACC', 'SPEED', 'CURRENT']
    const pidParameters = ['KP', 'KI', 'KD', 'KV']
    const limitQuery = reactive({ node: 'all', parameter: '' })
    const pidQuery = reactive({ node: 'all', parameter: '' })
    const limitWrite = reactive({ node: 1, parameter: 'all', values: [10, 5, 0.5] })
    const pidWrite = reactive({ node: 1, parameter: 'all', values: [0, 0, 0, 0] })
    const rgb = reactive({ mode: 11, r: 80, g: 200, b: 120 })
    const rgbModes = Array.from({ length: 12 }, (_, value) => ({ value, label: `模式 ${value}` }))
    const queries = [
      { label: '查询系统状态', command: '#STATUS' },
      { label: '查询关节位置', command: '#GETJPOS' },
      { label: '查询笛卡尔位姿', command: '#GETLPOS' },
      { label: '查询当前速度', command: '#GETSPEED' },
      { label: '查询命令模式', command: '#GETCMDMODE' },
      { label: '查询节点状态', command: '#ONLINE' },
    ]
    const send = (command) => {
      if (command === '#ONLINE' && onlineNode.value) command += ` ${onlineNode.value}`
      if (command.startsWith('#GETLIMIT all')) command = '#GETLIMIT all'
      return props.executeCommand(command.trim())
    }
    const reject = (message) => {
      state.error = message
      logMessage(message, 'error')
    }
    const valid = (value) => typeof value === 'number' && Number.isFinite(value)
    const write = (command, values) => {
      const parameters = values.parameter === 'all' ? values.values : [values.values[0]]
      if (!parameters.every(valid)) return reject('请填写有效的参数数值')
      return send(`${command} ${values.node} ${values.parameter === 'all' ? '' : values.parameter + ' '}${parameters.join(' ')}`)
    }
    const queryPid = () => send(`#GETPID ${pidQuery.node} ${pidQuery.node === 'all' ? '' : pidQuery.parameter}`)
    const setLimit = () => write('#SETLIMIT', limitWrite)
    const setPid = () => write('#SETPID', pidWrite)
    const sendCurrent = () => {
      if (!valid(handCurrent.value) || handCurrent.value <= 0 || handCurrent.value > 2) return reject('手爪电流必须大于 0 且不超过 2 A')
      return send(`!HD_I ${handCurrent.value}`)
    }
    const sendRgb = () => {
      const values = [rgb.r, rgb.g, rgb.b]
      if (!values.every((value) => Number.isInteger(value) && value >= 0 && value <= 255)) return reject('RGB 数值必须为 0～255 的整数')
      return send(`!RGB_CUSTOM ${values.join(' ')}`)
    }
    const settings = reactive({ record_interval_ms: 200, still_threshold_deg: 0.5, edit_speed_limit: 5 })
    const limits = ref([])
    const load = () => perform(async () => {
      Object.assign(settings, await request('/settings'))
      limits.value = (await request('/settings/limits')).joints
    }, '设置已读取')
    const save = () => perform(() => request('/settings', 'PUT', settings), '设置已保存')
    onMounted(load)
    return {
      state, settings, limits, load, save, queries, onlineNode, offsetNode, rebootNode,
      handCurrent, limitParameters, pidParameters, limitQuery, pidQuery, limitWrite,
      pidWrite, rgb, rgbModes, send, queryPid, setLimit, setPid, sendCurrent, sendRgb,
    }
  },
})
