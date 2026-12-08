import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises'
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
