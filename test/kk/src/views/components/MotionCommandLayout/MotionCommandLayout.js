const action = (name, value) => ({ name, value, type: 'action' })
const selector = (name, value = '') => ({ name, value, type: 'selector' })
const field = (name, value) => ({ name, value, type: 'field' })

export default {
  name: 'MotionCommandLayout',
  data() {
    return {
      rows: [
        {
          name: 'status',
          label: '系统状态、姿态、速度与命令模式',
          columns: 'repeat(5, minmax(0, 1fr)) minmax(0, 3fr)',
          cells: [
            action('STATUS', '系统状态'),
            action('GETJPOS', '关节位置'),
            action('GETIPOS', '笛卡尔位姿'),
            action('GETSPEED', '当前速度'),
            action('GETCMDMODE', '命令模式'),
            selector('CMDMODE', '1 · 顺序点位'),
          ],
        },
        {
          name: 'calibration',
          label: '标定、偏移、手爪与重启',
          columns: 'repeat(8, minmax(0, 1fr))',
          cells: [
            action('CALIB', '零点标定'),
            action('OFFSET', '设置零点偏移'),
            selector('ALL'),
            action('HD ZERO', '手爪标定'),
            action('HD_I', '设置手爪电流'),
            field('0.5', 'A'),
            action('REBOOT', '重启设备'),
            selector('ALL'),
          ],
        },
        {
          name: 'limits',
          label: '运动限制和 PID 控制参数',
          columns: '1.7fr 0.55fr 0.9fr 0.9fr 0.9fr 1.7fr 0.55fr 0.85fr 0.85fr 0.85fr 0.85fr',
          cells: [
            action('SETLIMIT', '设置运动限制'),
            selector('ALL'),
            field('ACC', '10'),
            field('SPEED', '5'),
            field('CURRENT', '0.5'),
            action('SETPID', '设置控制参数'),
            selector('ALL'),
            field('KP', '30'),
            field('KI', '0'),
            field('KD', '20'),
            field('KV', '0'),
          ],
        },
        {
          name: 'queries',
          label: '节点状态、运动限制与 PID 查询',
          columns: '1fr 1.6fr 1fr 1.6fr 1fr 1.6fr',
          cells: [
            action('ONLINE', '查询节点状态'),
            selector('ALL'),
            action('GETLIMIT', '查询运动限制'),
            selector('ALL'),
            action('GETPID', '查询控制参数'),
            selector('ALL'),
          ],
        },
        {
          name: 'lighting',
          label: '灯光、灯效模式和 RGB 颜色',
          columns: '1fr 1fr 1fr 2fr 1.2fr 0.7fr 0.7fr 0.7fr 0.25fr',
          cells: [
            action('RGB ON', '打开灯光'),
            action('RGB OFF', '关闭灯光'),
            action('MODE', '设置灯效模式'),
            selector('模式', '11 · 自动模式'),
            action('RGB', '自定义颜色'),
            field('R', '100'),
            field('G', '130'),
            field('B', '255'),
            field('●', ''),
          ],
        },
        {
          name: 'arm',
          label: '机械臂和手爪启停姿态',
          columns: 'repeat(6, minmax(0, 1fr))',
          cells: [
            action('START', '启动机械臂'),
            action('CLOSE', '休息并失能'),
            action('HOME', '工作姿态'),
            action('RESET', '休息姿态'),
            action('HD EN', '使能手爪'),
            action('HD DIS', '失能手爪'),
          ],
        },
      ],
    }
  },
}
