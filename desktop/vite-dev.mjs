import { pathToFileURL } from 'node:url'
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
  server: { host: '127.0.0.1', port: Number(port), strictPort: true, open: false },
})
await server.listen()
server.printUrls()

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => {
    await server.close()
    process.exit(0)
  })
}
