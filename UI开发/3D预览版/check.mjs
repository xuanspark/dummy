import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { Box3 } from 'three/src/math/Box3.js'
import model from './assets/arm.js'
import { transforms } from './src/RobotPreview/Viewer.js'
import { sample, timing } from './src/Live/Feedback.js'
import { receivePose } from './src/TeachPanel/TeachPreview.js'
import { handFields } from './src/TeachPanel/DraftPose.js'
import { fixedProjection, wristRadius } from './src/RobotPreview/Orbit.js'
import { Vector3 } from 'three/src/math/Vector3.js'

// 只使用独立内存，主动阻断任何意外网络访问。
const storage = new Map()
globalThis.localStorage = {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
}
globalThis.fetch = () => { throw new Error('测试中禁止网络请求') }
globalThis.WebSocket = class { constructor() { throw new Error('测试中禁止WebSocket') } }
const api = await import('./runtime/api.js')
let clock = 0
globalThis.performance = { now: () => clock }
const send = command => api.request('/device/command', 'POST', { command })
function advance(ms) {
  clock += ms
  return api.readStatus()
}
const { jointMotion } = await import('./src/RobotPreview/JointMotion.js')
const { orbitView, pivot } = await import('./src/RobotPreview/Orbit.js')
let count = 0
function verify(value) { assert.ok(value); count++ }

verify(api.readStatus().simulation === true)
const serial = {
  simulation: false, runtime: 'serial', connected: true, status_age_ms: 50,
  nodes: Array.from({ length: 7 }, (_, i) => ({ id: i + 1, online: true, age_ms: 30 })),
  joints_deg: [0, -75, 180.17, 0, 0.72, 0.46],
  hand_percent: 0, hand_online: true, hand_calibrated: true,
}
verify(sample(serial).pose[6] === 0 && sample(serial).pose[2] === 180.17)
verify(sample({ ...serial, hand_online: false }).pose[6] === null)
for (const patch of [{ connected: false }, { simulation: true }, { status_age_ms: 2970 },
  { nodes: serial.nodes.slice(1) }, { joints_deg: [NaN, 0, 0, 0, 0, 0] }]) {
  verify(sample({ ...serial, ...patch }) === null)
}
const first = { sample_seq: 1, sample_ms: 20, log_session_id: 'a' }
const second = { ...first, sample_ms: 120, sample_seq: 2, active: true }
verify(timing(first, first) === null && timing(second, first) === null)
verify(timing(second, { ...first, log_session_id: 'b' }).interval == null)
verify(timing(first, second).interval === 100)
verify(timing(first, { ...second, sample_ms: 1020 }).interval == null)
const empty = receivePose({ pose: null }, api.readStatus())
verify(empty.pose === null)
const measured = receivePose(empty, { ...serial, ...first })
const frozen = receivePose(measured, null)
verify(frozen.remaining === 0 && frozen.pose === measured.pose)
verify(receivePose(frozen, api.readStatus()).pose === measured.pose)
verify(receivePose(frozen, { ...serial, ...first, joints_deg: api.home }) === null)
const resumed = receivePose(frozen, { ...serial, ...second, hand_percent: 58 })
verify(resumed.remaining > 0 && resumed.pose[6] === 58 && resumed.pose[2] === 180.17)
const waiting = receivePose(empty, { ...serial, port_open: true, connected: false })
verify(!waiting.live && !waiting.pose)
const stalePort = { ...serial, port_open: true, connected: false, status_age_ms: 9114266 }
verify(!receivePose(empty, stalePort).live)
verify(!receivePose(empty, { ...serial, nodes: [] }).live)
verify(receivePose(waiting, serial).live)
for (const frame of [receivePose(measured, stalePort), measured, frozen, resumed]) {
  verify(frame.live && frame.pose !== null)
}
const closed = receivePose(frozen, { ...serial, connected: false, port_open: false })
verify(!closed.live && !closed.pose)
verify(receivePose(closed, { ...serial, ...first }).live)
const editRows = [{ ...api.newPoint(), hand_action: 'percent', hand_percent: 0 }, api.newPoint()]
verify(handFields(editRows, 75).join() === '0,0')
verify(handFields([api.newPoint()], 0)[0] === '0')
verify(handFields([{ hand_action: 'open' }, ...editRows], 15).join() === '100,0,0')
verify(editRows[1].hand_action === 'none')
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

// 从实际网格变换反算局部转角，避免只比较起终点而漏掉中间多转的整圈。
function localFrame(pose, axis) {
  const chain = transforms([...pose, 0])
  return chain[axis].clone().invert().multiply(chain[axis + 1])
}
function checkTravel(poses, axis) {
  let previous = localFrame(poses[0], axis)
  let distance = 0
  for (let i = 1; i < poses.length; i++) {
    const current = localFrame(poses[i], axis)
    const m = previous.invert().multiply(current).elements
    const sine = [m[1], m[6], m[6], m[8], m[6], m[8]][axis]
    const cosine = axis === 1 || axis === 2 || axis === 4 ? m[5] : m[0]
    const degrees = Math.atan2(sine, cosine) * 180 / Math.PI
    assert.ok(Math.abs(degrees - (poses[i][axis] - poses[i - 1][axis])) < 1e-7)
    distance += Math.abs(degrees)
    previous = current
  }
  return distance
}
const sweep = []
for (const direction of [-1, 1]) {
  for (let step = 0; step <= 34; step++) {
    sweep.push([direction * (step * 10 - 170), ...working.slice(1)])
  }
}
verify(Math.abs(checkTravel(sweep, 0) - 680) < 1e-7)
const targetAngles = [120, -45, 150, 175, -85, -179]
const motion = jointMotion(working, targetAngles, 0)
const sampledPath = Array.from({ length: 61 }, (_, i) => motion.sample(motion.end * i / 60))
for (let axis = 0; axis < 6; axis++) {
  verify(Math.abs(checkTravel(sampledPath, axis) - Math.abs(targetAngles[axis] - working[axis])) < 1e-7)
}
// 直接核对打包后的顶点，避免换装夹指后沿用过小的取景半径。
const raw = gunzipSync(Buffer.from(model.data, 'base64'))
let offset = 0
let maxRadius = 0
const bounds = model.parts.map(([group, color, count, size]) => {
  const vertices = new Int16Array(raw.buffer, raw.byteOffset + offset, count * 3)
  offset += count * 6 + size * 2
  if (group >= 4) {
    for (let i = 0; i < vertices.length; i += 3) {
      const z = Math.abs(vertices[i + 2] / 50 - 204) + (group >= 7 ? 23.99 : 0)
      maxRadius = Math.max(maxRadius, Math.hypot(vertices[i] / 50 + 0.7, vertices[i + 1] / 50 - 115, z))
    }
  }
  const box = new Box3().setFromArray(vertices)
  box.min.multiplyScalar(0.02)
  box.max.multiplyScalar(0.02)
  return { group, box }
})
verify(maxRadius <= wristRadius)
const baseBottom = Math.min(...bounds.filter(part => part.group === 0).map(part => part.box.min.z))
for (const aspect of [1059 / 867, 1059 / 917, 1.2]) {
  const aligned = fixedProjection(aspect, 0, 1, true, true)
  const bottom = new Vector3(0, 35, baseBottom).applyMatrix4(orbitView(0, 0, true, true)).applyMatrix4(aligned)
  verify(bottom.y > -1 && bottom.y < -0.99)
  verify(Math.abs(bottom.x) < 1e-9)
}
const original = fixedProjection(784 / 867, 0, 1, true)
const expanded = fixedProjection(1059 / 867, 0, 1, true, true)
verify(Math.abs(expanded.elements[5] / original.elements[5] - 1) < 0.001)
for (const [aspect, yaw, pitch] of [[412 / 363, 0, 0], [0.8, 1.1, 0.7], [1.8, 2.4, -1.5]]) {
  const camera = fixedProjection(aspect, pitch, 1).multiply(orbitView(yaw, pitch))
  const scene = new Box3()
  for (const pose of [
    [...folded, 0], [...working, 100], [-170, -3.8, 90, 0, 0, 0, 0],
    [-170, -75, 90, 0, 0, 0, 0], [0, 90, 35, 180, -35, 90, 100],
    [170, 0, 35, 0, -35, -180, 100], [0, 90, 180, -180, 100, 180, 100],
  ]) {
    const world = transforms(pose).map(m => m.premultiply(camera))
    for (const { group, box } of bounds) scene.union(box.clone().applyMatrix4(world[group]))
  }
  verify([...scene.min.toArray(), ...scene.max.toArray()].every(n => Math.abs(n) < 1))
}
const unfold = jointMotion(folded, working, 0)
for (const [aspect, yaw, pitch] of [[784 / 783, 0, 0], [704 / 1107, 1, -0.7], [1.8, 2, 1.4]]) {
  const camera = fixedProjection(aspect, pitch, 1, true).multiply(orbitView(yaw, pitch, true))
  const base = new Vector3(0, 35, 0).applyMatrix4(camera)
  for (const pose of [[...folded, 0], [...working, 100], [0, 85, 35, 0, -30, 0, 100]]) {
    const world = transforms(pose)
    const anchor = new Vector3(0, 35, 0).applyMatrix4(world[0]).applyMatrix4(camera)
    assert.ok(anchor.distanceTo(base) < 1e-8)
  }
  verify(fixedProjection(aspect, pitch, 1, true).elements[0] > fixedProjection(aspect, pitch, 1).elements[0])
}
for (const aspect of [0.8, 447 / 388, 1.8]) {
  const camera = fixedProjection(aspect, 0, 1, true).multiply(orbitView(0, 0, true))
  const scene = new Box3()
  for (let i = 0; i <= 100; i++) {
    const pose = unfold.sample(unfold.end * i / 100)
    for (const opening of [0, 100]) {
      const world = transforms([...pose, opening]).map(m => m.premultiply(camera))
      for (const { group, box } of bounds) scene.union(box.clone().applyMatrix4(world[group]))
    }
  }
  verify([...scene.min.toArray(), ...scene.max.toArray()].every(n => Math.abs(n) < 0.97))
}
assert.deepEqual(unfold.sample(unfold.end / 2), [0, -37.5, 135, 0, 0, 0])
verify(jointMotion(working, folded, 0).sample(unfold.end / 2)[2] === 135)
verify(jointMotion(folded, working, 0, 10).end === 12500)
const crossing = jointMotion([-170, 0, 90, 179, -100, -179], [170, 0, 90, -179, 100, 179], 0)
assert.deepEqual(crossing.sample(crossing.end / 2), [0, 0, 90, 0, 0, 0])
verify(crossing.sample(crossing.end * 0.75)[3] === -89.5)
function verifyPosture(enabled, homed) {
  const state = api.readStatus()
  assert.deepEqual(state.joints_deg, homed ? [0, 0, 90, 0, 0, 0] : [0, -75, 180, 0, 0, 0])
  verify(state.enabled === enabled && state.homed === homed)
}
verifyPosture(true, false)
for (const command of ['!HOME', '!START', '!HOME', '!RESET', '!CLOSE', '!START', '!HOME']) {
  await api.request('/device/command', 'POST', { command })
  advance(13000)
  advance(1000)
  verifyPosture(command !== '!CLOSE', command === '!HOME')
}
await api.request('/device/disconnect', 'POST')
verify(api.readStatus().connected === false)
await api.request('/device/connect', 'POST')
verify(api.readStatus().connected === true)
await api.request('/device/command', 'POST', { command: '!HD_POS 47' })
verify(advance(188).hand_percent === 23.5)
advance(200)
verify(api.readStatus().hand_percent === 47)
await api.request('/device/command', 'POST', { command: '#STATUS' })
verify(api.readLogs().slice(-2).map(row => row.direction).join(',') === 'tx,rx')

await send('!RESET')
await send('!HD_O')
await send('!HOME')
verify(advance(6250).joints_deg[1] === -37.5 && api.readStatus().queue === 2)
verify((await send('#GETSPEED')).lines[0].endsWith('10.00'))
await send('!PAUSE')
verify(advance(2000).joints_deg[1] === -37.5)
await send('!RESUME')
verify(advance(6250).joints_deg[1] === -75)
verify(advance(12500).homed && api.readStatus().hand_percent === 47)
verify(advance(212).hand_percent === 73.5)
verify(advance(212).hand_percent === 100)
verify(advance(720).homed)
await send('!CLOSE')
verify(advance(12500).enabled && api.readStatus().hand_percent === 100)
verify(advance(400).hand_percent === 50)
verify(!advance(400).enabled)
await assert.rejects(send('!HOME'))
await send('!START')
await send('!HD_DIS')
await assert.rejects(send('!HD_O'))
await send('!HD_EN')
verify((await send('#GETSPEED')).lines[0].endsWith('45.00'))
await send('&10,0,90,0,0,0,5')
assert.deepEqual(advance(12500).joints_deg, working)
verify(advance(1389).joints_deg[0].toFixed(2) === '5.00')
verify(advance(1389).joints_deg[0] === 10)
verify((await send('#GETSPEED')).lines[0].endsWith('5.00'))
await send('@214.5,0,332,0,90,0')
verify(advance(1389).joints_deg[0].toFixed(2) === '5.00')
assert.deepEqual(advance(1389).joints_deg, working)
await assert.rejects(send('@9999,0,0,0,0,0'))
const saved = await api.request('/programs', 'POST', {
  name: '独立交互检查', points: [
    { ...api.newPoint(), joints_deg: [20, 0, 90, 0, 0, 0], hand_action: 'percent', hand_percent: 30, dwell_ms: 100 },
    api.newPoint(),
  ],
})
verify(storage.size === 1 && storage.has('t3-split-layout-programs-v1'))
const testProgram = await api.request('/programs', 'POST', { name: '拖动采点', points: [] })
const executeRow = point => api.request('/motion', 'POST', { ...point, point_number: 2, speed_scale: 2 })
const row = { ...api.newPoint(), joints_deg: [10, 0, 90, 0, 0, 0], dwell_ms: 150 }
await executeRow(row)
row.joints_deg[0] = 40
const moving = advance(695)
verify(moving.point_progress.number === 2 && moving.point_progress.axis === 0)
verify(moving.point_progress.percent === 50 && Math.abs(moving.joints_deg[0] - 5) < 0.1)
verify(advance(700).point_progress.phase === '停留中')
verify(advance(150).point_progress.phase === '已到位')
await executeRow({ ...row, joints_deg: [10, 0, 90, 0, 0, 0], dwell_ms: 0 })
verify(api.readStatus().point_progress.phase === '已在该点')
await executeRow(api.newPoint())
verify(advance(1400).joints_deg[0] === 0)
verify(advance(2501).point_progress === null)
const path = '/programs/' + testProgram.id
const beginDrag = () => api.request('/teach/mode', 'POST', { enabled: true, supported_by_operator: true })
verify((await api.request('/teach/prepare', 'POST')).ready && api.readStatus().enabled)
await assert.rejects(api.request('/teach/mode', 'POST', { enabled: true }), /扶稳/)
verify(api.readStatus().enabled && !api.readStatus().teaching)
await beginDrag()
verify(!api.readStatus().enabled && api.readStatus().teaching)
api.dragAxis(0, 3)
api.dragAxis(6, 35)
const captured = await api.request(path + '/record?include_hand=true', 'POST')
verify(captured.points[0].joints_deg[0] === 3 && captured.points[0].hand_percent === 35)
api.dragAxis(0, 0)
api.dragAxis(6, 0)
const armOnly = await api.request(path + '/record?include_hand=false', 'POST')
verify(armOnly.points[1].hand_action === 'none')
await assert.rejects(api.request(path + '/run', 'POST', {}))
await api.request('/teach/mode', 'POST', { enabled: false })
api.dragAxis(0, 15)
verify(api.readStatus().joints_deg[0] === 0)
await assert.rejects(api.request(path + '/run', 'POST', { speed_scale: 0 }))
await assert.rejects(api.request(path + '/run', 'POST', { start_index: 2 }))
const partial = await api.request(path + '/run', 'POST', { start_index: 1, loops: 2 })
verify(api.readTask(partial.task_id).total_points === 2 && advance(10).hand_percent === 0)
for (let i = 0; i < 4 && api.readStatus().active; i++) advance(10)
verify(api.readTask(partial.task_id).state === 'succeeded')
const scaled = await api.request(path + '/run', 'POST', { speed_scale: 2 })
verify(api.readStatus().executing_speed === 10)
advance(1000)
advance(1000)
advance(1000)
advance(1000)
verify(api.readTask(scaled.task_id).state === 'succeeded')
api.slideHand(0)
// P0 与首点不同；反向试放只包含本次新增点，且不改变正式程序。
const ordered = await api.request('/programs', 'POST', { name: '顺序检查', points: [] })
const route = '/programs/' + ordered.id
api.slideJoint(0, -1)
await assert.rejects(api.request('/teach/prepare', 'POST'), /HOME/)
await assert.rejects(beginDrag(), /HOME/)
api.slideJoint(0, 0.2)
await beginDrag()
for (const angle of [1, 2]) {
  api.dragAxis(0, angle)
  await api.request(route + '/record?include_hand=false', 'POST')
}
await api.request('/teach/mode', 'POST', { enabled: false })
const preview = await api.request(route + '/preview-reverse', 'POST', {})
verify(api.readTask(preview.task_id).total_points === 2)
verify(advance(300).joints_deg[0] === 1 && advance(600).joints_deg[0] === 0)
assert.deepEqual((await api.request(route)).points.map(p => p.joints_deg[0]), [1, 2])
api.slideJoint(0, 3)
const forward = await api.request(route + '/run', 'POST', { return_origin: true, loops: 2 })
verify(advance(1200).joints_deg[0] === 0 && api.readTask(forward.task_id).completed_points === 0)
assert.deepEqual(Array.from({ length: 8 }, () => advance(300).joints_deg[0]), [1, 2, 1, 0, 1, 2, 1, 0])
verify(api.readTask(forward.task_id).completed_points === 4)
verify(api.readTask(forward.task_id).state === 'succeeded')
await assert.rejects(api.request(route + '/preview-reverse', 'POST', {}))
await api.request(route + '/run', 'POST', { return_origin: false })
advance(1)
verify(advance(300).joints_deg[0] === 1 && advance(300).joints_deg[0] === 2)
api.slideJoint(0, 0)
const result = await api.request(`/programs/${saved.id}/run`, 'POST', { loops: 2 })
verify(api.readTask(result.task_id).total_points === 4)
verify(advance(120).hand_percent === 15 && api.readStatus().joints_deg[0] < 1)
verify(advance(5440).joints_deg[0] === 20 && api.readTask(result.task_id).completed_points === 0)
advance(100)
verify(advance(5560).joints_deg[0] === 0 && api.readTask(result.task_id).current_loop === 2)
verify(advance(2780).joints_deg[0].toFixed(1) === '10.0')
await api.request(`/tasks/${result.task_id}/control`, 'POST', { command: 'pause' })
verify(api.readStatus().state === 'PAUSED')
verify(advance(5000).joints_deg[0].toFixed(1) === '10.0')
await api.request(`/tasks/${result.task_id}/control`, 'POST', { command: 'resume' })
verify(api.readStatus().state === 'NORMAL')
await api.request('/device/command', 'POST', { command: '!STOP' })
verify(api.readStatus().state === 'EMERGENCY_STOP' && api.readTask(result.task_id).state === 'stopped')
await send('!RESUME')
verify(advance(5000).joints_deg[0].toFixed(1) === '10.0' && !api.readStatus().active)
await send('!HOME')
await send('!HD_O')
advance(695)
await send('!STOP')
await send('!RESUME')
verify(advance(1000).joints_deg[0].toFixed(1) === '5.0' && api.readStatus().hand_percent === 30)
await send('!HOME')
advance(2000)
api.setPointSpeed(5)
await send('&0,0,90,0,0,6')
verify(advance(500).joints_deg[5] === 3)
await send('&0,0,90,0,0,0,10')
verify(advance(250).joints_deg[5] === 1.5 && api.readStatus().queue === 0)
verify(advance(250).joints_deg[5] === 0)
await send('#CMDMODE 1')
await send('&1,2,90,3,4,5,5')
verify(advance(1112).active === false)
assert.deepEqual(api.readStatus().joints_deg, [1, 2, 90, 3, 4, 5])
await send('#CMDMODE 4')
await assert.rejects(send('!HOME'))
await send('#CMDMODE 2')
await send('!HOME')
advance(15000)
await beginDrag()
const { createTrajectory } = await import('./runtime/Trajectory.js')
const initial = api.readStatus()
assert.throws(() => createTrajectory(49, initial))
const trace = createTrajectory(200, initial)
trace.sample(initial, 0)
trace.sample(initial, 218)
api.dragAxis(6, 75)
trace.sample(api.readStatus(), 429)
api.dragAxis(0, 8)
trace.sample(api.readStatus(), 658)
assert.throws(() => trace.sample({ ...initial, status_age_ms: 1200 }, 858))
assert.throws(() => trace.sample({ ...initial, hand_percent: null }, 859))
verify(trace.raw.length === 4 && trace.points.length === 3 && trace.points[0].dwell_ms === 218)
verify(trace.points[1].hand_percent === 75 && trace.points[2].time_ms === 658)
const auto = await api.request('/programs', 'POST', { name: '七通道连续录制', points: [] })
const autoPath = '/programs/' + auto.id
const payload = { ...trace, expected_revision: auto.revision }
const write = localStorage.setItem
localStorage.setItem = () => { throw new Error('存储已满') }
await assert.rejects(api.request(autoPath + '/trajectory', 'POST', payload), /存储/)
localStorage.setItem = write
const recorded = await api.request(autoPath + '/trajectory', 'POST', payload)
verify(recorded.recording.raw.length === 4 && recorded.points.length === 3)
const editState = await api.request('/teach/mode', 'POST', { enabled: true, mode: 'EDIT' })
verify(editState.teach_mode === 'EDIT' && editState.enabled && editState.joints_deg[0] === 8)
await api.request(autoPath + '/run', 'POST', { loops: 2, return_origin: true })
verify(advance(5000).joints_deg[0] === 0 && api.readStatus().hand_percent === 75)
verify(advance(5000).hand_percent === initial.hand_percent)
for (let i = 0; i < 18 && api.readStatus().active; i++) advance(5000)
verify(!api.readStatus().active && api.readStatus().hand_percent === initial.hand_percent)
await api.request('/teach/mode', 'POST', { enabled: false })
verify(api.readStatus().teach_mode === 'OFF' && api.readStatus().enabled)

const html = await readFile(new URL('../两栏布局/index.html', import.meta.url), 'utf8')
const bundle = await readFile(new URL('./assets/layout.js', import.meta.url), 'utf8')
const boardTwoHtml = await readFile(new URL('../三栏布局/index.html', import.meta.url), 'utf8')
const stream = await readFile(new URL('./live/Stream.js', import.meta.url), 'utf8')
for (const page of [html, boardTwoHtml]) {
  verify(page.includes('connect-src ws://127.0.0.1:8136/ws/status;'))
  verify(page.includes('live/Stream.js') && page.includes('id="app"'))
}
verify(!/\.send\s*\(|\bfetch\s*\(/.test(stream))
verify(!/\bfetch\s*\(|new\s+WebSocket\s*\(/.test(bundle))
verify(!bundle.includes('t3-html-preview-programs-v1'))
console.log(`独立测试版${count}项交互与隔离检查通过；不代表浏览器界面实看。`)
