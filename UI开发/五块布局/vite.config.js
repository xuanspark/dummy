import { defineConfig } from 'vite'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { extname, join, resolve } from 'node:path'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'
import { offlineRuntime } from '../../devtools/html_preview/build.mjs'
import { htmlPreviewSync } from '../../devtools/html_preview/plugin.mjs'

const previewRoot = fileURLToPath(new URL('../../test/cs', import.meta.url))
const previewEntries = new Map([
  ['/index.html', 'index.html'],
  ['/普通版.html', '普通版.html'],
  ['/ROS版.html', 'ROS版.html'],
])

function serveHtmlPreview() {
  return {
    name: 't3-html-preview-static',
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const requestUrl = new URL(request.url || '/', 'http://127.0.0.1')
        const pathname = decodeURIComponent(requestUrl.pathname)
        let relativePath = previewEntries.get(pathname)

        if (pathname === '/test/cs' || pathname === '/test/cs/') {
          response.statusCode = 302
          response.setHeader('Location', '/test/cs/index.html')
          response.end()
          return
        }

        if (pathname.startsWith('/test/cs/')) {
          relativePath = pathname.slice('/test/cs/'.length)
        }

        if (pathname === '/assets/workbench.js' || pathname === '/assets/workbench.css') {
          relativePath = pathname.slice(1)
        }

        if (!relativePath) {
          next()
          return
        }

        const filePath = resolve(join(previewRoot, relativePath))
        if (!filePath.startsWith(`${previewRoot}${process.platform === 'win32' ? '\\' : '/'}`)) {
          next()
          return
        }

        try {
          const fileInfo = await stat(filePath)
          if (!fileInfo.isFile()) {
            next()
            return
          }
        } catch {
          next()
          return
        }

        const contentTypes = {
          '.css': 'text/css; charset=utf-8',
          '.html': 'text/html; charset=utf-8',
          '.js': 'text/javascript; charset=utf-8',
          '.json': 'application/json; charset=utf-8',
        }
        response.statusCode = 200
        response.setHeader('Content-Type', contentTypes[extname(filePath).toLowerCase()] || 'application/octet-stream')
        createReadStream(filePath).pipe(response)
      })
    },
  }
}

export default defineConfig({
  plugins: [serveHtmlPreview(), offlineRuntime(), vue(), htmlPreviewSync()],
  resolve: {
    alias: { vue: fileURLToPath(new URL('./node_modules/vue/dist/vue.runtime.esm-bundler.js', import.meta.url)) },
  },
  build: {
    emptyOutDir: false,
  },
  server: {
    host: '127.0.0.1',
    port: 5175,
    strictPort: true,
    fs: {
      allow: [
        fileURLToPath(new URL('.', import.meta.url)),
        fileURLToPath(new URL('../../test/cs', import.meta.url)),
      ],
    },
  },
})
