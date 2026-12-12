import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

// 只使用独立内存，主动阻断任何意外网络访问。
const storage = new Map()
globalThis.localStorage = {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
}
globalThis.fetch = () => { throw new Error('测试中禁止网络请求') }
globalThis.WebSocket = class { constructor() { throw new Error('测试中禁止WebSocket') } }
const api = await import('./runtime/api.js')
const { jointMotion } = await import('./src/RobotPreview/JointMotion.js')
const { orbitView, pivot } = await import('./src/RobotPreview/Orbit.js')
let count = 0
function verify(value) { assert.ok(value); count++ }

verify(api.readStatus().simulation === true)
const difference = (a, b) => Math.max(...a.elements.map((v, i) => Math.abs(v - b.elements[i])))
const reference = orbitView(0.4, 0.2)
verify(difference(reference, orbitView(0.4 + 2 * Math.PI, 0.2)) < 1e-9)
verify(difference(reference, orbitView(0.4, 0.2 - 2 * Math.PI)) < 1e-9)
for (const pole of [Math.PI / 2, -Math.PI / 2]) {
  verify(difference(orbitView(0.4, pole - 1e-6), orbitView(0.4, pole + 1e-6)) < 0.001)
  verify(pivot.clone().applyMatrix4(orbitView(0.7, pole)).length() < 1e-9)
}
const folded = [0, -75, 180, 0, 0, 0]
const working = [0, 0, 90, 0, 0, 0]
const unfold = jointMotion(folded, working, 0)
assert.deepEqual(unfold.sample(unfold.end / 2), [0, -37.5, 135, 0, 0, 0])
verify(jointMotion(working, folded, 0).sample(unfold.end / 2)[2] === 135)
verify(jointMotion([0, 0, 90, 180, 0, -180], [0, 0, 90, -180, 0, 180], 0) === null)
const crossing = jointMotion([-170, 0, 90, 179, -100, -179], [170, 0, 90, -179, 100, 179], 0)
assert.deepEqual(crossing.sample(crossing.end / 2), [0, 0, 90, 180, 0, -180])
verify(crossing.sample(crossing.end * 0.75)[3] < -179)
function verifyPosture(enabled, homed) {
  const state = api.readStatus()
  assert.deepEqual(state.joints_deg, homed ? [0, 0, 90, 0, 0, 0] : [0, -75, 180, 0, 0, 0])
  verify(state.enabled === enabled && state.homed === homed)
}
verifyPosture(true, false)
for (const command of ['!HOME', '!START', '!HOME', '!RESET', '!CLOSE', '!START', '!HOME']) {
  await api.request('/device/command', 'POST', { command })
  verifyPosture(command !== '!CLOSE', command === '!HOME')
}
await api.request('/device/disconnect', 'POST')
verify(api.readStatus().connected === false)
await api.request('/device/connect', 'POST')
verify(api.readStatus().connected === true)
await api.request('/device/command', 'POST', { command: '!HD_POS 47' })
verify(api.readStatus().hand_percent === 47)
await api.request('/device/command', 'POST', { command: '#STATUS' })
verify(api.readLogs().slice(-2).map(row => row.direction).join(',') === 'tx,rx')

const saved = await api.request('/programs', 'POST', {
  name: '独立交互检查', points: [api.newPoint()],
})
verify(storage.size === 1 && storage.has('t3-split-layout-programs-v1'))
const result = await api.request(`/programs/${saved.id}/run`, 'POST', { loops: 2 })
verify(api.readTask(result.task_id).total_points === 2)
await api.request(`/tasks/${result.task_id}/control`, 'POST', { command: 'pause' })
verify(api.readStatus().state === 'PAUSED')
await api.request(`/tasks/${result.task_id}/control`, 'POST', { command: 'resume' })
verify(api.readStatus().state === 'NORMAL')
await api.request('/device/command', 'POST', { command: '!STOP' })
verify(api.readStatus().state === 'EMERGENCY_STOP' && api.readTask(result.task_id).state === 'stopped')

const html = await readFile(new URL('./index.html', import.meta.url), 'utf8')
const bundle = await readFile(new URL('./assets/layout.js', import.meta.url), 'utf8')
verify(html.includes("connect-src 'none'"))
verify(!/\bfetch\s*\(|new\s+WebSocket\s*\(/.test(bundle))
verify(!bundle.includes('t3-html-preview-programs-v1'))
console.log(`独立测试版${count}项交互与隔离检查通过；不代表浏览器界面实看。`)
