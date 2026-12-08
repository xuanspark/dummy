import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'
import { desktopMetadata, developmentServer } from '../../shared/developmentServer.mjs'
import { htmlPreviewSync } from '../../devtools/html_preview/plugin.mjs'

export default defineConfig({
  plugins: [vue(), desktopMetadata('ros2'), htmlPreviewSync()],
  resolve: {
    alias: { vue: fileURLToPath(new URL('./node_modules/vue/dist/vue.runtime.esm-bundler.js', import.meta.url)) },
  },
  build: { emptyOutDir: false },
  server: {
    ...developmentServer('ros2', 5176, 'http://127.0.0.1:8016'),
    fs: { allow: [fileURLToPath(new URL('../..', import.meta.url))] },
  },
})
