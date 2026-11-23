export const jointNames = ['J1', 'J2', 'J3', 'J4', 'J5', 'J6']

export const defaultConfig = {
  editSpeedLimit: 5,
  recordIntervalMs: 200,
  stillThresholdDeg: 0.5,
  dragDefaultSpeed: 5,
  jointLimits: {
    J1: [-170, 170],
    J2: [-75, 90],
    J3: [35, 180],
    J4: [-180, 180],
    J5: [-100, 100],
    J6: [-180, 180],
  },
}

export function createPoint(seq, joints = [0, 0, 90, 0, 0, 0], overrides = {}) {
  return {
    id: `${Date.now()}-${seq}-${Math.random().toString(16).slice(2)}`,
    seq,
    joints: [...joints],
    handAction: 'none',
    handPercent: 50,
    speed: 5,
    dwellMs: 0,
    timeMs: 0,
    kind: 'edit',
    note: '',
    ...overrides,
  }
}

export function createDemoProgram() {
  return {
    id: 1,
    name: '示教程序 1',
    note: '用于页面交互演示的本地程序',
    updatedAt: new Date().toISOString(),
    points: [
      createPoint(1),
      createPoint(2, [20, 10, 80, 0, 15, 0], { handAction: 'close', speed: 10, dwellMs: 500, timeMs: 4300, note: '夹取位置' }),
    ],
  }
}
