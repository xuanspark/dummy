import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'
import { offlineRuntime } from '../../devtools/html_preview/build.mjs'
import { htmlPreviewSync } from '../../devtools/html_preview/plugin.mjs'

export default defineConfig({
  plugins: [offlineRuntime(), vue(), htmlPreviewSync()],
  resolve: {
    alias: { vue: fileURLToPath(new URL('./node_modules/vue/dist/vue.runtime.esm-bundler.js', import.meta.url)) },
  },
  build: {
    emptyOutDir: false,
  },
  server: {
    host: '127.0.0.1',
    port: 5178,
    strictPort: true,
    fs: {
      allow: [
        fileURLToPath(new URL('.', import.meta.url)),
        fileURLToPath(new URL('../../test/cs', import.meta.url)),
      ],
    },
  },
})
