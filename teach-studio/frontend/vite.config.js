import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: { vue: fileURLToPath(new URL('./node_modules/vue/dist/vue.runtime.esm-bundler.js', import.meta.url)) },
  },
  build: { emptyOutDir: false },
  server: {
    host: '127.0.0.1',
    port: 5176,
    strictPort: true,
    fs: { allow: [fileURLToPath(new URL('../..', import.meta.url))] },
    proxy: {
      // 前端接口模块也位于 api 目录，不能将该模块代理到后端。
      '^/api/(?!client\\.js(?:\\?|$))': 'http://127.0.0.1:8016',
      '/ws': { target: 'ws://127.0.0.1:8016', ws: true },
    },
  },
})
