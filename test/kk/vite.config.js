import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  build: {
    emptyOutDir: false,
  },
  server: {
    host: '127.0.0.1',
    port: 5178,
    strictPort: true,
  },
})
