import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { syncCopies } from '../sync.mjs'

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 't3-sync-test-'))
  async function put(file, content) {
    await mkdir(dirname(join(root, file)), { recursive: true })
    await writeFile(join(root, file), content)
  }
  const get = file => readFile(join(root, file), 'utf8')
  await put('shared/pages/Example/page.html', '<p>同步示例</p>\r\n')
  await syncCopies(root)
  return { root, put, get }
}

test('前端与HTML文件独立，双向同步保持原始字节', async () => {
  const { root, put, get } = await fixture()
  await put('test/cs/pages/Example/page.html', '<p>离线修改</p>\r\n')
  assert.equal(await get('shared/pages/Example/page.html'), '<p>同步示例</p>\r\n')
  await assert.rejects(syncCopies(root, { check: true }), /尚未同步/)
  await syncCopies(root)
  assert.equal(await get('shared/pages/Example/page.html'), '<p>离线修改</p>\r\n')
  await put('shared/pages/Example/page.html', '<p>前端修改</p>\n')
  await syncCopies(root)
  assert.equal(await get('test/cs/pages/Example/page.html'), '<p>前端修改</p>\n')
  await syncCopies(root, { check: true })
})

test('冲突阻止本轮全部写入并保留两边内容', async () => {
  const { root, put, get } = await fixture()
  await put('shared/pages/Example/page.html', 'frontend')
  await put('test/cs/pages/Example/page.html', 'html')
  await put('shared/workbench/new.js', 'export const value = 1\n')
  await assert.rejects(syncCopies(root), /同步已停止/)
  assert.equal(await get('shared/pages/Example/page.html'), 'frontend')
  assert.equal(await get('test/cs/pages/Example/page.html'), 'html')
  await assert.rejects(get('test/cs/source/new.js'), { code: 'ENOENT' })
})

test('缺失文件不传播删除；离线新增脚本能同步回前端', async () => {
  const { root, put, get } = await fixture()
  await put('test/cs/source/new.js', 'export const value = 2\n')
  await syncCopies(root)
  assert.equal(await get('shared/workbench/new.js'), 'export const value = 2\n')
  const stateFile = 'test/cs/sync-state.json'
  const state = JSON.parse(await get(stateFile))
  state.files['shared/workbench/missing.js'] = 'previous-digest'
  await put(stateFile, JSON.stringify(state))
  await assert.rejects(syncCopies(root), /missing/)
  assert.equal(await get('shared/workbench/new.js'), 'export const value = 2\n')
})

test('显式退役只更新双边缺失的基线，检查模式和默认同步都不修改文件', async () => {
  const { root, get, put } = await fixture()
  const frontend = 'shared/pages/Example/page.html'
  const html = 'test/cs/pages/Example/page.html'
  const stateFile = 'test/cs/sync-state.json'
  const baseline = await get(stateFile)
  await rename(join(root, frontend), join(root, 'original.html'))
  await rename(join(root, html), join(root, 'offline.html'))
  await put('shared/workbench/new.js', 'export const value = 1\n')
  await assert.rejects(syncCopies(root), /missing/)
  await assert.rejects(syncCopies(root, { check: true, retire: [frontend] }), /retired/)
  await assert.rejects(syncCopies(root, { retire: [frontend, 'shared/pages/unknown.html'] }), /退役已停止/)
  assert.equal(await get(stateFile), baseline)
  await assert.rejects(get('test/cs/source/new.js'), { code: 'ENOENT' })
  await syncCopies(root, { retire: [frontend] })
  const state = JSON.parse(await get(stateFile))
  assert.equal(Object.hasOwn(state.files, frontend), false)
  assert.ok(state.lastChanges.some(change => change.frontend === frontend && change.direction === 'retired'))
  assert.equal(await get('test/cs/source/new.js'), 'export const value = 1\n')
  for (const path of [frontend, html]) await assert.rejects(get(path), { code: 'ENOENT' })
  await syncCopies(root, { check: true })
})

test('退役拒绝单边缺失、仍然存在、离线别名和未登记路径，未列入的缺失项仍阻止写入', async () => {
  const { root, get, put } = await fixture()
  const frontend = 'shared/pages/Example/page.html'
  const html = 'test/cs/pages/Example/page.html'
  const other = 'shared/workbench/other.js'
  await put(other, 'export const value = 2\n')
  await syncCopies(root)
  const baseline = await get('test/cs/sync-state.json')
  await assert.rejects(syncCopies(root, { retire: [frontend] }), /退役已停止/)
  await rename(join(root, frontend), join(root, 'original.html'))
  await assert.rejects(syncCopies(root, { retire: [frontend] }), /退役已停止/)
  assert.equal(await get(html), '<p>同步示例</p>\r\n')
  await rename(join(root, html), join(root, 'offline.html'))
  await assert.rejects(syncCopies(root, { retire: [html] }), /退役已停止/)
  await assert.rejects(syncCopies(root, { retire: ['shared/pages/*'] }), /退役已停止/)
  await rename(join(root, 'test/cs/source/other.js'), join(root, 'offline.js'))
  await assert.rejects(syncCopies(root, { retire: [frontend] }), /missing/)
  await assert.rejects(syncCopies(root, { retire: [frontend, other] }), /退役已停止/)
  assert.equal(await get(other), 'export const value = 2\n')
  assert.equal(await get('test/cs/sync-state.json'), baseline)
})
