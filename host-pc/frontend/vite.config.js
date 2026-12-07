import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'
import { desktopMetadata, developmentServer } from '../../shared/developmentServer.mjs'

export default defineConfig({
  plugins: [vue(), desktopMetadata('local')],
  resolve: {
    alias: { vue: fileURLToPath(new URL('./node_modules/vue/dist/vue.runtime.esm-bundler.js', import.meta.url)) },
  },
  build: {
    // 保留已有构建文件，避免重建时自动删除本地文件。
    emptyOutDir: false,
  },
  server: {
    ...developmentServer('local', 5177, 'http://127.0.0.1:8136'),
    fs: { allow: [fileURLToPath(new URL('../..', import.meta.url))] },
  },
})
