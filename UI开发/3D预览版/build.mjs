import { createHash } from 'node:crypto'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const folder = dirname(fileURLToPath(import.meta.url))
const root = resolve(folder, '../..')
const offline = join(folder, 'legacy')
const dependencies = join(root, 'host-pc/frontend/node_modules')
const normalize = path => path.replaceAll('\\', '/')
// 统一换行后校验文本，避免Git跨平台检出换行导致误报。
const hash = value => createHash('sha256').update(value.toString().replaceAll('\r\n', '\n')).digest('hex')
const metadata = JSON.parse(await readFile(join(folder, 'package.json'), 'utf8'))
const ownApi = normalize(join(folder, 'runtime/api.js'))
const sourceApi = normalize(join(offline, 'source/api.js'))
const oldOfflineApi = normalize(join(offline, 'runtime/api.js'))
const sourceUpdates = normalize(join(offline, 'source/statusUpdates.mjs'))

if (process.argv.includes('--check')) {
  const record = JSON.parse(await readFile(join(folder, '构建记录.json'), 'utf8'))
  for (const [path, digest] of Object.entries({ ...record.sources, ...record.outputs })) {
    if (hash(await readFile(resolve(folder, path))) !== digest) throw new Error(`测试版构建已过期：${path}`)
  }
  console.log('独立分栏测试版资源校验通过')
} else {
  const { build } = await import(pathToFileURL(join(dependencies, 'vite/dist/node/index.js')))
  const { default: vue } = await import(pathToFileURL(join(dependencies, '@vitejs/plugin-vue/dist/index.mjs')))
  const sources = new Map()
  const licenseFile = join(folder, 'node_modules/three/LICENSE')
  const license = (await readFile(licenseFile, 'utf8')).trim()
  const bundle = await build({
    configFile: false,
    root: folder,
    publicDir: false,
    plugins: [{
      name: 'isolated-layout-runtime',
      enforce: 'pre',
      resolveId(source, importer) {
        if (!importer || !source.startsWith('.')) return
        const origin = normalize(importer.split('?')[0])
        const target = normalize(resolve(dirname(origin), source))
        if ((target === sourceApi && origin !== ownApi) || target === oldOfflineApi) return ownApi
        if (target === sourceUpdates) return join(offline, 'runtime/statusUpdates.js')
      },
      async generateBundle(_options, chunks) {
        for (const chunk of Object.values(chunks)) {
          if (chunk.type !== 'chunk') continue
          for (const id of Object.keys(chunk.modules)) {
            const file = normalize(id.split('?')[0])
            if (file.startsWith(normalize(join(root, 'shared')) + '/') ||
                file.startsWith(normalize(join(root, 'test/cs')) + '/')) {
              throw new Error(`3D 预览不能引用正式版或 HTML 版的业务源码：${file}`)
            }
            if (file.startsWith(normalize(folder) + '/')) {
              sources.set(file, hash(await readFile(file)))
            }
          }
        }
      },
    }, vue()],
    resolve: { alias: { vue: join(dependencies, 'vue/dist/vue.runtime.esm-bundler.js') } },
    define: { 'process.env.NODE_ENV': '"production"' },
    build: {
      write: false,
      emptyOutDir: false,
      minify: false,
      cssMinify: false,
      sourcemap: false,
      lib: { entry: join(folder, 'src/main.js'), name: 'T3SplitPreview', formats: ['iife'],
        fileName: () => 'layout.js', cssFileName: 'layout' },
    },
  })
  await mkdir(join(folder, 'assets'), { recursive: true })
  const outputs = {}
  sources.set(normalize(join(folder, 'build_model.py')), hash(await readFile(join(folder, 'build_model.py'))))
  for (const item of (Array.isArray(bundle) ? bundle[0] : bundle).output) {
    const path = `assets/${item.fileName}`
    if (!['assets/layout.js', 'assets/layout.css'].includes(path)) throw new Error(`非预期测试版资源：${path}`)
    const content = item.type === 'chunk'
      ? `/*!\n${license}\n*/\n${item.code.replace(/^[ \t]+$/gm, '')}`
      : item.source
    await writeFile(join(folder, path), content)
    outputs[path] = hash(content)
  }
  for (const path of [
    'index.html', 'live/Stream.js', 'build.mjs', 'package.json',
    '../两栏布局/index.html', '../两栏布局/参考整合版.html', '../两栏布局/参考整合版-优化.html',
    '../三栏布局/index.html', '../三栏布局/Board.css',
  ]) {
    sources.set(normalize(join(folder, path)), hash(await readFile(join(folder, path))))
  }
  const sourceRecords = Object.fromEntries([...sources].sort().map(([path, digest]) => [
    normalize(relative(folder, path)), digest,
  ]))
  await writeFile(join(folder, '构建记录.json'), JSON.stringify({ version: metadata.version, checksum: 'sha256-utf8-lf',
    sources: sourceRecords, outputs }, null, 2) + '\n')
  console.log('两栏和三栏共用的 3D 预览资源已生成')
}
