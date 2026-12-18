import { createHash } from 'node:crypto'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

const mappings = [
  ['shared/workbench', 'test/cs/source'],
  ['shared/pages', 'test/cs/pages'],
]
const digest = value => createHash('sha256').update(value).digest('hex')

async function readOptional(file) {
  try { return await readFile(file) }
  catch (error) { if (error.code === 'ENOENT') return null; throw error }
}

async function inventory(root, folder) {
  const files = []
  async function walk(relative) {
    let entries
    try { entries = await readdir(join(root, folder, relative), { withFileTypes: true }) }
    catch (error) { if (error.code === 'ENOENT') return; throw error }
    for (const entry of entries) {
      const path = relative ? `${relative}/${entry.name}` : entry.name
      if (entry.isSymbolicLink()) throw new Error(`同步目录不允许链接：${folder}/${path}`)
      if (entry.isDirectory() && !['tests', 'node_modules', '__pycache__'].includes(entry.name)) await walk(path)
      else if (entry.isFile()) files.push(path)
    }
  }
  await walk('')
  return files
}

export async function inspectSync(root) {
  const stateFile = join(root, 'test/cs/sync-state.json')
  const raw = await readOptional(stateFile)
  const previous = raw ? JSON.parse(raw.toString('utf8')) : { files: {} }
  const entries = []
  for (const [frontend, html] of mappings) {
    const known = Object.keys(previous.files).filter(key => key.startsWith(`${frontend}/`)).map(key => key.slice(frontend.length + 1))
    const names = new Set([...await inventory(root, frontend), ...await inventory(root, html), ...known])
    for (const name of [...names].sort()) {
      const left = `${frontend}/${name}`
      const right = `${html}/${name}`
      const a = await readOptional(join(root, left))
      const b = await readOptional(join(root, right))
      const ah = a === null ? null : digest(a)
      const bh = b === null ? null : digest(b)
      const base = previous.files[left]
      let status = 'synced'
      if (base && (a === null || b === null)) status = 'missing'
      else if (ah !== bh) {
        if ((!base && b === null) || (base && bh === base)) status = 'frontend-to-html'
        else if ((!base && a === null) || (base && ah === base)) status = 'html-to-frontend'
        else status = 'conflict'
      }
      entries.push({ frontend: left, html: right, status, a, b, ah, bh })
    }
  }
  return { stateFile, previous, entries }
}

export async function syncCopies(root, { check = false, retire = [] } = {}) {
  if (!Array.isArray(retire) || retire.some(path => typeof path !== 'string')) {
    throw new TypeError('退役清单必须是前端文件路径数组')
  }
  const { stateFile, previous, entries } = await inspectSync(root)
  // 只退役逐项核对过的双边缺失记录，不自动删除任何文件。
  const byFrontend = new Map(entries.map(entry => [entry.frontend, entry]))
  for (const path of new Set(retire)) {
    const entry = byFrontend.get(path)
    if (entry?.status !== 'missing' || entry.a !== null || entry.b !== null) {
      throw new Error(`退役已停止，仅允许已建立基线且两侧均不存在的前端文件：${path}`)
    }
    entry.status = 'retired'
  }
  const blocked = entries.filter(entry => ['conflict', 'missing'].includes(entry.status))
  if (blocked.length) {
    throw new Error(`同步已停止，文件冲突或缺失，请人工核对，两边均未覆盖：\n${blocked.map(entry => `${entry.frontend} ↔ ${entry.html} (${entry.status})`).join('\n')}`)
  }
  const changes = entries.filter(entry => entry.status !== 'synced')
  if (check) {
    if (changes.length) throw new Error(`两份文件尚未同步：\n${changes.map(entry => `${entry.status}: ${entry.frontend}`).join('\n')}`)
    return { changes: [] }
  }
  // 完成全部冲突检查后才复制；按原始字节同步，不转换中文或换行。
  for (const entry of changes) {
    if (entry.status === 'retired') continue
    const forward = entry.status === 'frontend-to-html'
    const destination = join(root, forward ? entry.html : entry.frontend)
    await mkdir(dirname(destination), { recursive: true })
    await writeFile(destination, forward ? entry.a : entry.b)
  }
  const files = Object.fromEntries(entries
    .filter(entry => entry.status !== 'retired')
    .map(entry => [entry.frontend, entry.status === 'html-to-frontend' ? entry.bh : entry.ah]))
  if (changes.length || JSON.stringify(previous.files) !== JSON.stringify(files)) {
    await mkdir(dirname(stateFile), { recursive: true })
    await writeFile(stateFile, JSON.stringify({
      updatedAt: new Date().toISOString(),
      files,
      lastChanges: changes.map(({ frontend, html, status }) => ({ frontend, html, direction: status })),
    }, null, 2) + '\n')
  }
  return { changes }
}
