import { defineComponent, reactive, ref } from 'vue'
import Icon from '../../components/Icon.vue'
import { request } from '../../api.js'

export default defineComponent({
  components: { Icon },
  props: { bench: { type: Object, required: true } },
  setup(props) {
    const queries = [
      { name: '系统状态', title: 'STATUS', command: '#STATUS', tone: 'slate' },
      { name: '关节位置', title: 'GETJPOS', command: '#GETJPOS', tone: 'blue' },
      { name: '笛卡尔位姿', title: 'GETLPOS', command: '#GETLPOS', tone: 'purple' },
      { name: '当前速度', title: 'GETSPEED', command: '#GETSPEED', tone: 'green' },
      { name: '命令模式', title: 'GETCMDMODE', command: '#GETCMDMODE', tone: 'orange' },
    ]
    const offsetNode = ref('all')
    const rebootNode = ref('all')
    const onlineNode = ref('all')
    const current = ref(0.5)
    const limit = reactive({ node: 'all', acc: 10, speed: 5, current: 0.5 })
    const pid = reactive({ node: 'all', kp: 30, ki: 0, kd: 20, kv: 0 })
    const limitQuery = reactive({ node: 'all', parameter: '' })
    const pidQuery = reactive({ node: 'all', parameter: '' })
    const light = reactive({ mode: 11, red: 100, green: 130, blue: 255 })
    const modes = ['关闭', '红色', '橙色', '黄色', '绿色', '青色', '蓝色', '紫色', '自定义', '彩虹流水', '白色呼吸', '自动模式']
    const nodes = value => value === 'all' ? [1, 2, 3, 4, 5, 6, 7] : [Number(value)]
    const send = command => props.bench.command(command)
    async function sendCommands(commands) {
      const query = commands.every(value => value.startsWith('#GET'))
      if (!query && !await props.bench.confirm('确认写入节点参数', `将依次发送 ${commands.length} 条参数写入指令。请确认节点和各参数正确；若中途失败将停止后续写入，已成功写入的节点保留结果。`)) return
      return props.bench.perform(async () => {
        let result
        for (const command of commands) {
          result = await request('/device/command', 'POST', { command, confirmed: !query })
        }
        return result
      }, query ? '参数已回读，请查看终端' : '节点参数已写入并获得设备应答')
    }
    const writeLimit = () => sendCommands(nodes(limit.node).map(node => `#SETLIMIT ${node} ${limit.acc} ${limit.speed} ${limit.current}`))
    const writePid = () => sendCommands(nodes(pid.node).map(node => `#SETPID ${node} ${pid.kp} ${pid.ki} ${pid.kd} ${pid.kv}`))
    function queryParameters(prefix, values) {
      if (!values.parameter) return send(`${prefix} ${values.node}`)
      return sendCommands(nodes(values.node).map(node => `${prefix} ${node} ${values.parameter}`))
    }
    return { queries, offsetNode, rebootNode, onlineNode, current, limit, pid, limitQuery, pidQuery, light, modes, send, writeLimit, writePid, queryParameters }
  },
})
