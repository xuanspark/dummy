import Workbench from '../../../cs/source/Integrated/Integrated.js'
import RobotPreview from '../RobotPreview/RobotPreview.vue'

// 复用离线版交互，所有测试版布局状态只保存在本窗口。
export default {
  ...Workbench,
  components: { ...Workbench.components, RobotPreview },
  setup(props, context) {
    const state = Workbench.setup(props, context)
    return { ...state }
  },
}
