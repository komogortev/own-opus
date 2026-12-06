/**
 * Web Worker: builds planet mesh buffers off the main thread and transfers them back.
 * Message in: { id, req: PlanetBuildRequest }. Message out: { id, buffers } or { id, error }.
 */
import { buildPlanetBuffers, transferablesOf, type PlanetBuildRequest } from './buffers'

interface WorkerScope {
  onmessage: ((e: MessageEvent<{ id: number; req: PlanetBuildRequest }>) => void) | null
  postMessage(msg: unknown, transfer?: Transferable[]): void
}
const scope = self as unknown as WorkerScope

scope.onmessage = (e) => {
  const { id, req } = e.data
  try {
    const t0 = performance.now()
    const buffers = buildPlanetBuffers(req)
    scope.postMessage({ id, buffers, workerMs: performance.now() - t0 }, transferablesOf(buffers))
  } catch (err) {
    scope.postMessage({ id, error: err instanceof Error ? err.message : String(err) })
  }
}
