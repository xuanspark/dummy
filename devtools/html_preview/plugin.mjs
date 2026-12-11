import { join } from 'node:path'
import { isPreviewSource, root, syncHtml } from './build.mjs'

export function htmlPreviewSync() {
  let development = false
  let failed = false
  let finishDevelopment = async () => {}
  return {
    name: 't3-html-preview-sync',
    configResolved(config) { development = config.command === 'serve' },
    async buildStart() { if (!development) await syncHtml() },
    configureServer(server) {
      let timer
      let running = false
      let pending = false
      let activeUpdate = Promise.resolve()
      function update() {
        if (running) { pending = true; return activeUpdate }
        running = true
        activeUpdate = (async () => {
          try {
            do {
              pending = false
              const result = await syncHtml()
              if (result.changed) server.config.logger.info('离线HTML已同步至 test/cs')
            } while (pending)
          } catch (error) { server.config.logger.error(`离线HTML同步失败：${error.message}`) }
          finally { running = false }
        })()
        return activeUpdate
      }
      finishDevelopment = () => activeUpdate
      server.watcher.add(['shared/workbench', 'shared/pages', 'test/cs/source', 'test/cs/pages', 'test/cs/runtime', 'host-pc/frontend/package.json', 'teach-studio/frontend/package.json'].map(path => join(root, path)))
      const listener = (_event, file) => {
        if (!isPreviewSource(file)) return
        clearTimeout(timer)
        timer = setTimeout(update, 350)
      }
      server.watcher.on('all', listener)
      server.httpServer?.once('close', () => { clearTimeout(timer); server.watcher.off('all', listener) })
      void update()
    },
    buildEnd(error) { failed = Boolean(error) },
    async closeBundle() {
      if (development) await finishDevelopment()
      else if (!failed) await syncHtml()
    },
  }
}
