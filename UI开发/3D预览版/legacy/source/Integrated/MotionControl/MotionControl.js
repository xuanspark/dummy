import { ref } from 'vue'
import MotionControl from '../../views/MotionControl/MotionControl.js'

export default {
  ...MotionControl,
  setup(props) {
    return {
      ...MotionControl.setup(props),
      commandMode: ref(1),
      commands: [
        { title: 'START', name: '启动机械臂', command: '!START', tone: 'green' },
        { title: 'CLOSE', name: '休息并失能', command: '!CLOSE', tone: 'purple' },
        { title: 'HOME', name: '工作姿态', command: '!HOME', tone: 'blue' },
        { title: 'RESET', name: '休息姿态', command: '!RESET', tone: 'gray' },
        { title: 'HD EN', name: '使能手爪', command: '!HD_EN', tone: 'teal' },
        { title: 'HD DIS', name: '失能手爪', command: '!HD_DIS', tone: 'orange' },
      ],
    }
  },
}
