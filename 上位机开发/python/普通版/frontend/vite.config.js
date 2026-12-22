import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'
import { desktopMetadata, developmentServer } from './developmentServer.mjs'

const frontendOutput = process.env.T3_FRONTEND_DIST || 'dist'

export default defineConfig({
  plugins: [vue(), desktopMetadata('local')],
  resolve: {
    alias: { vue: fileURLToPath(new URL('./node_modules/vue/dist/vue.runtime.esm-bundler.js', import.meta.url)) },
  },
  build: {
    // 保留已有构建文件，避免重建时自动删除本地文件。
    outDir: frontendOutput,
    emptyOutDir: true,
  },
  server: {
    ...developmentServer('local', 5176, 'http://127.0.0.1:8136'),
  },
})
