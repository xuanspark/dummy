export function developmentServer(edition, port, defaultBackend) {
  const backend = process.env.T3_BACKEND_URL || defaultBackend
  return {
    host: '127.0.0.1',
    port,
    strictPort: true,
    open: false,
    proxy: {
      '^/api/(?!client\\.js(?:\\?|$))': { target: backend, changeOrigin: true },
      '/ws': { target: backend, ws: true, changeOrigin: true },
    },
    watch: { ignored: ['**/artifacts/**', '**/.git/**', '**/dist/**'] },
  }
}

export function desktopMetadata(edition) {
  let backend
  return {
    name: 't3-desktop-development',
    apply: 'serve',
    configResolved(config) {
      const proxy = Object.entries(config.server.proxy || {})
        .find(([key]) => key.includes('/api'))?.[1]
      backend = typeof proxy === 'string' ? proxy : proxy?.target
    },
    configureServer(server) {
      server.middlewares.use('/__t3_desktop', (request, response) => {
        response.setHeader('Content-Type', 'application/json; charset=utf-8')
        response.setHeader('Cache-Control', 'no-store')
        response.end(JSON.stringify({
          application: 't3-workbench', edition, mode: 'development',
          backend, hmr: server.config.server.hmr !== false,
        }))
      })
    },
  }
}
