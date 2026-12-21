import assert from 'node:assert/strict'
import test from 'node:test'
import { commandButtonEnabled, commandIssue, commandPrompt, controlAction, isQuery, needsCommandConfirmation, parameterCommands, parameterIssue, sameDevice } from '../commandPolicy.mjs'

const idle = {
  connected: true, enabled: false, active: false, queue: 0, log_session_id: 'first',
  state: 'NORMAL', fault: 'none', teach_mode: 'OFF', teaching: false,
  hand_enabled: false, joints_deg: [0, -75, 180, 0, 0, 0],
  nodes: Array.from({ length: 7 }, (_, i) => ({ id: i + 1, online: true, age_ms: 250 })),
}

test('维护命令要求已失能且七节点有效，查询仍可用于定位异常', () => {
  const commands = [
    '#REBOOT 0', '#OFFSET_J all', '#CMDMODE 3', '#SETLIMIT 1 ACC 30', '#SETPID 7 KP 10',
    '!RGB_MODE 11', '!RGB_CUSTOM 0 127 255', '!RGB_OFF', '!RGB_ON', '!HD_I 0.5', '!HD_ZERO',
  ]
  for (const command of commands) {
    assert.equal(commandIssue(idle, command), '')
    for (const change of [
      { enabled: true }, { hand_enabled: true }, { active_task_id: 'task' }, { active: true }, { queue: 1 },
      { requires_review: true }, { state: 'EMERGENCY_STOP' }, { teach_mode: 'DRAG' },
      { nodes: idle.nodes.with(5, { id: 6, online: true, age_ms: 251 }) },
    ]) {
      const state = { ...idle, ...change }
      assert.ok(commandIssue(state, command), command)
      assert.equal(commandIssue(state, '#GETLIMIT 1 CURRENT'), '')
    }
  }
})

test('批量写入先检查最小限流；单节点、整组和终端都遵守相同上限', () => {
  assert.equal(parameterIssue('#SETLIMIT', 'all', [100, 30, 1.2]), '')
  assert.match(parameterIssue('#SETLIMIT', 'all', [10, 5, 2]), /1\.2 A/)
  for (const node of [1, 2, 3, 4, 5, 6, 7]) {
    const max = node <= 3 ? 2 : 1.2
    assert.equal(commandIssue(idle, `#SETLIMIT ${node} 100 30 ${max}`), '')
    assert.match(commandIssue(idle, `#SETLIMIT ${node} CURRENT ${max + 0.001}`), /CUR/)
  }
  assert.match(commandIssue(idle, '#SETLIMIT 1 SPEED 50'), /SPD/)
  assert.equal(commandIssue(idle, '#SETLIMIT 1 100 30 2'), '')
  assert.match(commandIssue(idle, '#SETLIMIT 1 1001 30 2'), /ACC/)
  assert.equal(commandIssue(idle, '#SETPID 1 5000 5000 5000 5000'), '')
  assert.match(commandIssue(idle, '#SETPID 1 0 0 0 5001'), /5000/)
  assert.match(commandIssue(idle, '#SETPID 1 KP 1.2'), /整数/)
  assert.equal(commandIssue({ ...idle, enabled: true }, '&0,0,90,0,0,0,2,100'), '')
})

test('限制和 PID 参数默认可空，部分填写按单参数发送，全部填写发送整组命令', () => {
  assert.deepEqual(parameterCommands('#SETLIMIT', 'all', ['', 5, 0.5]), [
    '#SETLIMIT all SPEED 5', '#SETLIMIT all CURRENT 0.5',
  ])
  assert.deepEqual(parameterCommands('#SETPID', '2', [30, '', 20, 0]), [
    '#SETPID 2 KP 30', '#SETPID 2 KD 20', '#SETPID 2 KV 0',
  ])
  assert.deepEqual(parameterCommands('#SETLIMIT', '4', [10, 5, 1.2]), [
    '#SETLIMIT 4 10 5 1.2',
  ])
  assert.deepEqual(parameterCommands('#SETPID', 'all', ['', '', '', '']), [])
})

test('连接不代表已使能；启动、运动和示教入口服从不同前置条件', () => {
  const enabled = { ...idle, enabled: true, hand_enabled: true }
  assert.equal(commandIssue(idle, '!START'), '')
  for (const value of ['!HOME', '!CLOSE', '!RESET', '!HD_EN', '!HD_DIS']) {
    assert.ok(commandIssue(idle, value))
    assert.equal(commandIssue(enabled, value), '')
  }
  assert.equal(commandIssue(idle, '!CALIBRATION'), '')
  assert.ok(commandIssue(enabled, '!CALIBRATION'))
  for (const value of ['!TEACH_DRAG', '!TEACH_ON']) {
    assert.match(commandIssue(enabled, value), /示教控制页/)
  }
  assert.match(commandIssue(enabled, '!HD_POS 50'), /开度参考/)
  assert.equal(commandIssue({ ...enabled, hand_reference: true, hand_percent: 0 }, '!HD_POS 50'), '')
  assert.equal(commandIssue({ ...idle, teaching: true, state: 'TEACHING', teach_mode: 'DRAG' }, '!TEACH_OFF'), '')
})

test('连接开放普通按钮，启动回包后开放运动，失能及异常重新限制', () => {
  const started = { ...idle, enabled: true }
  for (const command of ['#STATUS', '#SETLIMIT', '!RGB_ON', '!START']) {
    assert.equal(commandButtonEnabled({ ...idle, connected: false }, command), false)
    assert.equal(commandButtonEnabled(idle, command), true)
    assert.equal(commandButtonEnabled(started, command), true)
  }
  assert.ok(commandIssue(started, '#SETLIMIT 1 10 5 1'))
  for (const command of ['!HOME', '!RESET', '!CLOSE', '!HD_EN', '!HD_DIS']) {
    assert.equal(commandButtonEnabled(idle, command), false)
    assert.equal(commandButtonEnabled(started, command), true)
    for (const change of [{ enabled: false }, { connected: false }, { state: 'EMERGENCY_STOP' },
      { state: 'PAUSED' }, { operation: { state: 'waiting' } }, { active: true }, { requires_review: true }]) {
      assert.equal(commandButtonEnabled({ ...started, ...change }, command), false)
    }
  }
  assert.equal(commandButtonEnabled(idle, '!CALIBRATION'), true)
  assert.equal(commandButtonEnabled(started, '!CALIBRATION'), true)
})

test('灯光和常规参数直接写入，运动及维护操作仍需确认', () => {
  for (const value of ['!RGB_ON', '!RGB_OFF', '!RGB_MODE 11', '!RGB_CUSTOM 1 2 3',
    '#CMDMODE 2', '!HD_I 0.5', '#SETLIMIT 1 SPEED 5', '#SETPID 7 KI 3']) {
    assert.equal(needsCommandConfirmation(value), false, value)
    assert.equal(isQuery(value), false, value)
    assert.ok(commandIssue({ ...idle, enabled: true }, value), value)
  }
  for (const value of ['!START', '!HOME', '!CLOSE', '!RESET', '!HD_POS 10', '!HD_ZERO', '!CALIBRATION',
    '#OFFSET_J all', '#REBOOT 0', '!TEACH_EDIT', '&0 0 90 0 0 0 2', '!RGB_ON_EXTRA']) {
    assert.equal(needsCommandConfirmation(value), true, value)
  }
  assert.equal(needsCommandConfirmation('#ONLINE 7'), false)
})

test('只识别完整查询名，控制入口不接收额外参数，旧确认不能跨设备', () => {
  assert.equal(isQuery('#ONLINE 7'), true)
  assert.equal(isQuery('#GETDATA'), false)
  assert.ok(commandIssue(idle, '#STATUS\n!START'))
  assert.equal(controlAction('!STOP'), 'stop')
  assert.equal(controlAction('!STOP 1'), undefined)
  assert.equal(sameDevice(idle, { ...idle, enabled: true }), true)
  assert.equal(sameDevice(idle, { ...idle, log_session_id: 'second' }), false)
  assert.equal(sameDevice(idle, { ...idle, connected: false }), false)
})

test('零偏与重启区分主控和节点，标定列出实际运动', () => {
  assert.match(commandPrompt('#OFFSET_J all'), /只把当前位置写入.*不执行联合标定/)
  assert.match(commandPrompt('#OFFSET_J 7'), /涉及 J7/)
  assert.doesNotMatch(commandPrompt('#OFFSET_J 3'), /手爪标定/)
  assert.match(commandPrompt('#REBOOT 0'), /主控.*重新连接/)
  assert.match(commandPrompt('#REBOOT 7'), /J7.*查询节点/)
  assert.match(commandPrompt('!HD_ZERO'), /自动开合/)
  assert.match(commandPrompt('!CALIBRATION'), /J1～J6.*J7.*失能/)
})
