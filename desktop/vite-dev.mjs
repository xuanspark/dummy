import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'

const [root, port, backend] = process.argv.slice(2)
if (!root || !port || !backend) throw new Error('缺少前端目录、端口或后端地址')
process.env.T3_BACKEND_URL = backend
const viteUrl = pathToFileURL(path.join(root, 'node_modules/vite/dist/node/index.js'))
const { createServer } = await import(viteUrl.href)
const server = await createServer({
  root,
  configFile: path.join(root, 'vite.config.js'),
  clearScreen: false,
  server: {
    host: '127.0.0.1',
    port: Number(port),
    strictPort: true,
    open: false,
    // 项目外只允许验收脚本使用的热更新探针。
    fs: { allow: [root, fileURLToPath(new URL('./tests/hmr-probe.css', import.meta.url))] },
  },
})
let stopping = false
async function shutdown(code = 0) {
  if (stopping) return
  stopping = true
  try { await server.close() }
  finally { process.exit(code) }
}

// 私有标准输入只由创建此服务的协调器持有，不增加网络停止接口。
process.stdin.setEncoding('utf8')
let input = ''
process.stdin.on('data', value => {
  input += value
  if (input.includes('shutdown\n')) void shutdown()
})
process.stdin.on('end', () => { void shutdown() })
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => { void shutdown() })
}

try {
  await server.listen()
  server.printUrls()
} catch (error) {
  console.error(error)
  await shutdown(1)
}
