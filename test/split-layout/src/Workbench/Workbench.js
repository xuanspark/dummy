import Workbench from '../../../cs/source/Integrated/Integrated.js'
import RobotPreview from '../RobotPreview/RobotPreview.vue'

const { BasicSettings, MotionControl } = Workbench.components
const shortcuts = [
  { title: 'START', name: '启动机械臂', command: '!START', tone: 'green' },
  { title: 'CLOSE', name: '休息并失能', command: '!CLOSE', tone: 'purple' },
  { title: 'HOME', name: '工作姿态', command: '!HOME', tone: 'blue' },
]

// 复用离线版交互，所有测试版布局状态只保存在本窗口。
export default {
  ...Workbench,
  components: {
    ...Workbench.components,
    RobotPreview,
    BasicSettings: {
      ...BasicSettings,
      setup(props) {
        const state = BasicSettings.setup(props)
        return { ...state, queries: [...state.queries, ...shortcuts] }
      },
    },
    MotionControl: {
      ...MotionControl,
      setup(props) {
        const state = MotionControl.setup(props)
        const commands = state.commands.filter(item =>
          !shortcuts.some(shortcut => shortcut.command === item.command)
        )
        return { ...state, commands }
      },
    },
  },
  setup(props, context) {
    const state = Workbench.setup(props, context)
    return { ...state }
  },
}
