import assert from 'node:assert/strict'
import test from 'node:test'
import { readyNotice, workbenchName } from '../workbenchIdentity.mjs'

test('启动提示在健康检查确认运行模式后生成', () => {
  assert.equal(workbenchName('local', 'Python后端'), 'Python后端普通版')
  assert.equal(workbenchName('ros2', 'Rust后端'), 'Rust后端ROS版')
  assert.equal(readyNotice('local', 'Python后端', 'local_simulation'), 'Python后端普通版工作台已就绪，请连接设备')
  assert.equal(readyNotice('ros2', 'Rust后端', 'ros2'), 'Rust后端ROS版工作台已就绪，请连接设备')
})

test('离线预览使用本地提示，尚未完成健康检查时不提前显示', () => {
  assert.equal(readyNotice('local', '', 'offline_preview'), '模拟工作台已就绪，仅使用本地演示数据')
  assert.equal(readyNotice('local', '', ''), '')
})
