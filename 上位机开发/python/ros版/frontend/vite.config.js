import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'
import { desktopMetadata, developmentServer } from './developmentServer.mjs'

const frontendOutput = process.env.T3_FRONTEND_DIST || 'dist'

export default defineConfig(({ mode }) => ({
  plugins: [vue(), desktopMetadata('ros2')],
  resolve: {
    alias: { vue: fileURLToPath(new URL('./node_modules/vue/dist/vue.runtime.esm-bundler.js', import.meta.url)) },
  },
  build: { outDir: frontendOutput, emptyOutDir: true },
  server: developmentServer('ros2', 5177,
    loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)), 'T3_BACKEND_URL').T3_BACKEND_URL ||
      'http://127.0.0.1:8016'),
}))
