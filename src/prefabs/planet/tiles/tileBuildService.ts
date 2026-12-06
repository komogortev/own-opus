/**
 * Where tile buffers get built: the same contract as `PlanetBuildService` (`../buildService.ts`),
 * for tiles. `build(req)` never builds synchronously inside the call; after `dispose()` pending and
 * new builds reject with `BuildCancelled`.
 */
import { BuildCancelled } from '../buildService'
import { buildTileBuffers, type TileBuffers, type TileBuildRequest } from './tileBuffers'

export interface TileBuildService {
  build(req: TileBuildRequest): Promise<TileBuffers>
  readonly pending: number
  dispose(): void
}

/** Test double: builds queue until `flush()`. */
export class ManualTileBuildService implements TileBuildService {
  private queue: { req: TileBuildRequest; resolve: (b: TileBuffers) => void; reject: (e: unknown) => void }[] = []
  private disposed = false
  built = 0

  get pending(): number {
    return this.queue.length
  }

  build(req: TileBuildRequest): Promise<TileBuffers> {
    if (this.disposed) return Promise.reject(new BuildCancelled())
    return new Promise((resolve, reject) => this.queue.push({ req, resolve, reject }))
  }

  async flush(): Promise<void> {
    const q = this.queue
    this.queue = []
    for (const item of q) {
      this.built++
      item.resolve(buildTileBuffers(item.req))
    }
    for (let i = 0; i < 3; i++) await Promise.resolve()
  }

  dispose(): void {
    this.disposed = true
    for (const item of this.queue) item.reject(new BuildCancelled())
    this.queue = []
  }
}

/** A small pool of dedicated workers; each request goes to the least-loaded one. */
export class WorkerTileBuildService implements TileBuildService {
  private workers: { w: Worker; load: number }[] = []
  private nextId = 1
  private waiting = new Map<number, { resolve: (b: TileBuffers) => void; reject: (e: unknown) => void; slot: number }>()
  private disposed = false
  /** Worker-side build time of finished requests, ms (last and max). */
  lastWorkerMs = 0
  maxWorkerMs = 0
  built = 0

  constructor(count = 2) {
    for (let i = 0; i < count; i++) {
      const w = new Worker(new URL('./tileWorker.ts', import.meta.url), { type: 'module' })
      w.onmessage = (e: MessageEvent<{ id: number; buffers?: TileBuffers; error?: string; workerMs?: number }>) => {
        const entry = this.waiting.get(e.data.id)
        if (!entry) return
        this.waiting.delete(e.data.id)
        this.workers[entry.slot].load--
        if (e.data.buffers) {
          this.built++
          this.lastWorkerMs = e.data.workerMs ?? 0
          this.maxWorkerMs = Math.max(this.maxWorkerMs, this.lastWorkerMs)
          entry.resolve(e.data.buffers)
        } else entry.reject(new Error(e.data.error ?? 'tile build failed'))
      }
      const slot = i
      // A worker that fails to load or throws at top level answers nothing: reject its waiting builds.
      w.onerror = (e) => {
        console.error('[tiles] worker error', e.message)
        for (const [id, entry] of this.waiting) {
          if (entry.slot !== slot) continue
          this.waiting.delete(id)
          this.workers[slot].load--
          entry.reject(new Error(`tile worker failed: ${e.message}`))
        }
      }
      this.workers.push({ w, load: 0 })
    }
  }

  get pending(): number {
    return this.waiting.size
  }

  build(req: TileBuildRequest): Promise<TileBuffers> {
    if (this.disposed) return Promise.reject(new BuildCancelled())
    const id = this.nextId++
    let slot = 0
    for (let i = 1; i < this.workers.length; i++) if (this.workers[i].load < this.workers[slot].load) slot = i
    this.workers[slot].load++
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve, reject, slot })
      this.workers[slot].w.postMessage({ id, req })
    })
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    for (const { w } of this.workers) w.terminate()
    for (const entry of this.waiting.values()) entry.reject(new BuildCancelled())
    this.waiting.clear()
  }
}
