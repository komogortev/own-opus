/**
 * Web Worker: builds tile buffers off the main thread and transfers them back.
 * In: { id, req: TileBuildRequest }. Out: { id, buffers, workerMs } or { id, error }.
 */
import { buildTileBuffers, tileTransferables, type TileBuildRequest } from './tileBuffers'

interface WorkerScope {
  onmessage: ((e: MessageEvent<{ id: number; req: TileBuildRequest }>) => void) | null
  postMessage(msg: unknown, transfer?: Transferable[]): void
}
const scope = self as unknown as WorkerScope

scope.onmessage = (e) => {
  const { id, req } = e.data
  try {
    const t0 = performance.now()
    const buffers = buildTileBuffers(req)
    scope.postMessage({ id, buffers, workerMs: performance.now() - t0 }, tileTransferables(buffers))
  } catch (err) {
    scope.postMessage({ id, error: err instanceof Error ? err.message : String(err) })
  }
}
