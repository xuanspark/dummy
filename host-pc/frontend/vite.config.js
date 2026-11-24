import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  build: {
    // 保留已有构建文件，避免重建时自动删除本地文件。
    emptyOutDir: false,
  },
  server: {
    host: '127.0.0.1',
    port: 5177,
    strictPort: true,
    proxy: {
      '/api': 'http://127.0.0.1:8017',
      '/ws': { target: 'ws://127.0.0.1:8017', ws: true },
    },
  },
})
