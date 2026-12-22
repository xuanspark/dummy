import test from 'node:test'
import assert from 'node:assert/strict'

import {
  buildDeviceParameterMemory,
  extractDeviceParameterValues,
  getMemoryJointParameters,
} from '../src/utils/deviceMemory.js'

test('实机回读会按 J1～J7 保存完整节点缓存', () => {
  const snapshot = buildDeviceParameterMemory({
    sampledAt: '2026-12-22T15:00:00Z',
    source: 'device',
    joints: {
      1: {
        ACC: { configured: 10, applied: 10 },
        SPEED: { value: 20 },
        CURRENT: 2,
        KP: 200,
        KI: 300,
        KD: 250,
        KV: 80,
      },
      J7: { acceleration: 8, speed: 12, currentLimit: 1.2, kp: 195, ki: 300, kd: 250, kv: 80 },
    },
  })

  assert.deepEqual(Object.keys(snapshot.joints).sort(), ['J1', 'J7'])
  assert.equal(getMemoryJointParameters(snapshot, 'J1').KP, 200)
  assert.deepEqual(extractDeviceParameterValues(getMemoryJointParameters(snapshot, 'J1')), {
    acceleration: 10,
    speed: 20,
    currentLimit: 2,
    kp: 200,
    ki: 300,
    kd: 250,
    kv: 80,
  })
})

test('新的回读缓存可以完整替换上一轮数据，节点切换只取对应记录', () => {
  const first = buildDeviceParameterMemory({ joints: { J1: { ACC: 10 }, J2: { ACC: 20 } } })
  const second = buildDeviceParameterMemory({ joints: { J1: { ACC: 11 } } })

  assert.equal(extractDeviceParameterValues(getMemoryJointParameters(first, 'J2')).acceleration, 20)
  assert.equal(extractDeviceParameterValues(getMemoryJointParameters(second, 'J1')).acceleration, 11)
  assert.equal(getMemoryJointParameters(second, 'J2'), null)
})
