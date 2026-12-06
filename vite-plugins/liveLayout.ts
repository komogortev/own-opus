/**
 * Live layout, server side (owner 2026-12-05, dev server only). While a page in live mode (`?live=layout`) has said
 * hello in the last 15 s, an edit to a file the station scene imports does not go through Vite's normal HMR (which
 * would reload the page): the plugin gives the edited chain fresh timestamps (`src/dev/liveGraph.ts`) and tells the page,
 * which imports the scene again and remounts only the station (`src/liveLayout.ts`). With no live page, nothing changes.
 */
import { normalizePath, type Plugin } from 'vite'
import { resolve } from 'node:path'
import { isLiveShell, liveInvalidationSet, type LiveGraphNode } from '../src/dev/liveGraph'

const HELLO_TTL_MS = 15_000
export const LIVE_ROOT = 'src/modules/StationModule.ts'

/** The fields of Vite's module node the plugin writes (EnvironmentModuleNode, Vite 6). */
interface ViteNode extends LiveGraphNode {
  url: string
  lastHMRTimestamp: number
  lastHMRInvalidationReceived: boolean
  transformResult: { etag?: string } | null
  invalidationState: unknown
}

export function liveLayoutPlugin(): Plugin {
  let lastHello = 0
  return {
    name: 'live-layout',
    apply: 'serve',
    configureServer(server) {
      server.ws.on('live:hello', () => (lastHello = Date.now()))
    },
    hotUpdate({ file, modules, timestamp, server }) {
      if (this.environment.name !== 'client' || Date.now() - lastHello > HELLO_TTL_MS) return
      const graph = this.environment.moduleGraph
      const root = graph.getModuleById(normalizePath(resolve(server.config.root, LIVE_ROOT))) as unknown as ViteNode | undefined
      if (!root) return
      const set = liveInvalidationSet(modules as unknown as ViteNode[], root, isLiveShell)
      if (!set) return
      for (const m of set) {
        const etag = m.transformResult?.etag
        if (etag) graph.etagToModuleMap.delete(etag)
        m.transformResult = null
        m.invalidationState = 'HARD_INVALIDATED'
        m.lastHMRTimestamp = timestamp
        m.lastHMRInvalidationReceived = false
      }
      const rel = normalizePath(file).replace(normalizePath(server.config.root) + '/', '')
      server.config.logger.info(`[live] ${rel}: station rebuild (${set.size} modules fresh)`, { timestamp: true })
      this.environment.hot.send({ type: 'custom', event: 'live:layout', data: { url: root.url, t: timestamp, file: rel } })
      return []
    },
  }
}
