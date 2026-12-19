import { createHash } from 'node:crypto'
import { mkdir, readFile, readdir, writeFile, open, unlink } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { inspectSync, syncCopies } from './sync.mjs'

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const output = join(root, 'test/cs')
const localPath = '上位机开发/python/普通版/frontend'
const rosPath = '上位机开发/python/ros版/frontend'
const frontend = join(root, localPath)
export const previewEntries = [localPath, rosPath].flatMap(dir => [dir + '/package.json', dir + '/LiveApp.vue'])
const hash = value => createHash('sha256').update(value).digest('hex')
const normalize = value => value.replaceAll('\\', '/')
const delay = duration => new Promise(resolveDelay => setTimeout(resolveDelay, duration))

export function isPreviewSource(file) {
  const relative = normalize(resolve(file)).slice(normalize(root).length + 1)
  return /^(shared\/(workbench|pages)\/(?!tests\/)|test\/cs\/(source|pages|runtime)\/|devtools\/html_preview\/)/.test(relative)
    || previewEntries.includes(relative)
}

async function sourceHashes() {
  const files = []
  async function walk(folder) {
    for (const entry of await readdir(join(root, folder), { withFileTypes: true })) {
      const relative = `${folder}/${entry.name}`
      if (entry.isDirectory() && !['tests', 'node_modules', '__pycache__'].includes(entry.name)) await walk(relative)
      else if (entry.isFile() && /\.(vue|html|css|js|mjs|json)$/.test(entry.name)) files.push(relative)
    }
  }
  for (const folder of ['shared/workbench', 'shared/pages', 'test/cs/source', 'test/cs/pages', 'test/cs/runtime', 'devtools/html_preview']) await walk(folder)
  files.push(...previewEntries)
  const entries = await Promise.all(files.sort().map(async file => [file, hash(await readFile(join(root, file)))]))
  return Object.fromEntries(entries)
}

async function isCurrent(sources) {
  try {
    const record = JSON.parse(await readFile(join(output, '同步记录.json'), 'utf8'))
    if (JSON.stringify(record.sources) !== JSON.stringify(sources)) return false
    for (const [file, digest] of Object.entries(record.outputs)) {
      if (hash(await readFile(join(output, file))) !== digest) return false
    }
    return true
  } catch { return false }
}

// 测试开发服务和离线 HTML 使用同一套演示接口，开发时也不向设备发起请求。
export function offlineRuntime() {
  const api = normalize(join(output, 'source/api.js'))
  const updates = normalize(join(output, 'source/statusUpdates.mjs'))
  const offlineApi = normalize(join(output, 'runtime/api.js'))
  const offlineUpdates = normalize(join(output, 'runtime/statusUpdates.js'))
  const shared = normalize(join(root, 'shared')) + '/'
  return {
    name: 'offline-runtime-only',
    enforce: 'pre',
    resolveId(source, importer) {
      if (!importer || !source.startsWith('.')) return
      const from = normalize(importer.split('?')[0])
      const target = normalize(resolve(dirname(from), source))
      // 演示接口自身只从原模块读取常量和点位构造函数。
      if (target === api && from !== offlineApi) return offlineApi
      if (target === updates) return offlineUpdates
    },
    generateBundle(_options, chunks) {
      for (const chunk of Object.values(chunks)) {
        if (chunk.type !== 'chunk') continue
        for (const id of Object.keys(chunk.modules)) {
          if (normalize(id).startsWith(shared)) {
            throw new Error(`离线版不能引用正式前端源码：${id}`)
          }
        }
      }
    },
  }
}

export async function syncHtml({ check = false, offlineOnly = false } = {}) {
  if (check) {
    await syncCopies(root, { check: true })
    if (!await isCurrent(await sourceHashes())) throw new Error('HTML预览与源码不同步，请运行 npm run html:sync')
    return { changed: false }
  }
  const lockPath = join(tmpdir(), `t3-html-${hash(root).slice(0, 16)}.lock`)
  let lock
  for (let attempt = 0; attempt < 100; attempt++) {
    try { lock = await open(lockPath, 'wx'); break }
    catch (error) { if (error.code !== 'EEXIST') throw error; await delay(300) }
  }
  if (!lock) throw new Error(`HTML同步仍被占用，请检查同步进程：${lockPath}`)
  try {
    if (!offlineOnly) await syncCopies(root)
    const sources = await sourceHashes()
    if (await isCurrent(sources)) return { changed: false }
    const { build } = await import(pathToFileURL(join(frontend, 'node_modules/vite/dist/node/index.js')))
    const { default: vue } = await import(pathToFileURL(join(frontend, 'node_modules/@vitejs/plugin-vue/dist/index.mjs')))
    const local = JSON.parse(await readFile(join(frontend, 'package.json'), 'utf8'))
    const ros = JSON.parse(await readFile(join(root, rosPath, 'package.json'), 'utf8'))
    const bundle = await build({
      configFile: false, root: frontend, publicDir: false, logLevel: 'warn',
      plugins: [offlineRuntime(), vue()],
      resolve: { alias: { vue: join(frontend, 'node_modules/vue/dist/vue.runtime.esm-bundler.js') } },
      define: { __LOCAL_VERSION__: JSON.stringify(local.version), __ROS_VERSION__: JSON.stringify(ros.version), 'process.env.NODE_ENV': '"production"' },
      build: {
        write: false, emptyOutDir: false, minify: false, cssMinify: false, sourcemap: false,
        lib: { entry: join(output, 'runtime/main.js'), name: 'T3OfflinePreview', formats: ['iife'], fileName: () => 'workbench.js', cssFileName: 'workbench' },
      },
    })
    await mkdir(join(output, 'assets'), { recursive: true })
    const outputs = {}
    for (const item of (Array.isArray(bundle) ? bundle[0] : bundle).output) {
      const file = `assets/${item.fileName}`
      const content = item.type === 'chunk' ? item.code : item.source
      await writeFile(join(output, file), content)
      outputs[file] = hash(content)
    }
    if (!outputs['assets/workbench.js'] || !outputs['assets/workbench.css']) throw new Error('离线构建未生成完整JS与CSS')
    await writeFile(join(output, '同步记录.json'), JSON.stringify({ versions: { local: local.version, ros2: ros.version }, sources, outputs }, null, 2) + '\n')
    return { changed: true }
  } finally {
    await lock.close()
    await unlink(lockPath)
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.includes('--status')) {
      const { entries } = await inspectSync(root)
      const pending = entries.filter(entry => entry.status !== 'synced')
      console.log(`独立文件同步进度：${entries.length - pending.length}/${entries.length}`)
      for (const entry of pending) console.log(`${entry.status}: ${entry.frontend} ↔ ${entry.html}`)
      if (pending.length) process.exitCode = 1
    } else {
      const result = await syncHtml({ check: process.argv.includes('--check'), offlineOnly: process.argv.includes('--offline-only') })
      console.log(result.changed ? 'HTML预览已生成：test/cs/index.html' : 'HTML资源校验通过')
    }
  } catch (error) { console.error(error.message); process.exitCode = 1 }
}
