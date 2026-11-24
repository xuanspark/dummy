import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  server: {
    host: '127.0.0.1',
    port: 5176,
    strictPort: true,
    proxy: {
      // 前端接口模块也位于 api 目录，不能将该模块代理到后端。
      '^/api/(?!client\\.js(?:\\?|$))': 'http://127.0.0.1:8016',
      '/ws': { target: 'ws://127.0.0.1:8016', ws: true },
    },
  },
})
