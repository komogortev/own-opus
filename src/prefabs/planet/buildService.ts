/**
 * Where planet mesh buffers get built. The detail streamer only sees `PlanetBuildService`, so the
 * browser can build in a worker while tests build on demand.
 *
 * Contract: `build(req)` returns a promise of buffers and never builds synchronously inside the
 * call. After `dispose()`, pending and new builds reject with `BuildCancelled`.
 */
import { buildPlanetBuffers, type PlanetBuffers, type PlanetBuildRequest } from './buffers'

export class BuildCancelled extends Error {
  constructor() {
    super('planet build cancelled: service disposed')
    this.name = 'BuildCancelled'
  }
}

export interface PlanetBuildService {
  build(req: PlanetBuildRequest): Promise<PlanetBuffers>
  /** Builds requested and not yet settled. */
  readonly pending: number
  dispose(): void
}

/**
 * Builds on the main thread in a later macrotask. Not hitch-free (the build still blocks the frame
 * it lands in); it is the default where no Worker exists (node tests, SSR).
 */
export class InlineBuildService implements PlanetBuildService {
  private disposed = false
  pending = 0

  build(req: PlanetBuildRequest): Promise<PlanetBuffers> {
    if (this.disposed) return Promise.reject(new BuildCancelled())
    this.pending++
    return new Promise<PlanetBuffers>((resolve, reject) => {
      setTimeout(() => {
        this.pending--
        if (this.disposed) return reject(new BuildCancelled())
        try {
          resolve(buildPlanetBuffers(req))
        } catch (e) {
          reject(e)
        }
      }, 0)
    })
  }

  dispose(): void {
    this.disposed = true
  }
}

/** Test double: builds queue up until `flush()`, so a test controls when a level becomes ready. */
export class ManualBuildService implements PlanetBuildService {
  private queue: { req: PlanetBuildRequest; resolve: (b: PlanetBuffers) => void; reject: (e: unknown) => void }[] = []
  private disposed = false
  /** Every request ever made, in order (`detail` per request). */
  readonly requested: PlanetBuildRequest[] = []

  get pending(): number {
    return this.queue.length
  }

  build(req: PlanetBuildRequest): Promise<PlanetBuffers> {
    if (this.disposed) return Promise.reject(new BuildCancelled())
    this.requested.push(req)
    return new Promise((resolve, reject) => this.queue.push({ req, resolve, reject }))
  }

  /** Builds every queued request and lets the resulting promise callbacks run. */
  async flush(): Promise<void> {
    const q = this.queue
    this.queue = []
    for (const item of q) item.resolve(buildPlanetBuffers(item.req))
    for (let i = 0; i < 3; i++) await Promise.resolve()
  }

  dispose(): void {
    this.disposed = true
    for (const item of this.queue) item.reject(new BuildCancelled())
    this.queue = []
  }
}

/** One dedicated worker; requests are answered in order. */
export class WorkerBuildService implements PlanetBuildService {
  private worker: Worker
  private nextId = 1
  private waiting = new Map<number, { resolve: (b: PlanetBuffers) => void; reject: (e: unknown) => void }>()
  private disposed = false
  /** Worker-side build time of the last finished request, ms. */
  lastWorkerMs = 0

  constructor() {
    this.worker = new Worker(new URL('./buildWorker.ts', import.meta.url), { type: 'module' })
    this.worker.onmessage = (e: MessageEvent<{ id: number; buffers?: PlanetBuffers; error?: string; workerMs?: number }>) => {
      const w = this.waiting.get(e.data.id)
      if (!w) return
      this.waiting.delete(e.data.id)
      if (e.data.buffers) {
        this.lastWorkerMs = e.data.workerMs ?? 0
        w.resolve(e.data.buffers)
      } else w.reject(new Error(e.data.error ?? 'planet build failed'))
    }
  }

  get pending(): number {
    return this.waiting.size
  }

  build(req: PlanetBuildRequest): Promise<PlanetBuffers> {
    if (this.disposed) return Promise.reject(new BuildCancelled())
    const id = this.nextId++
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve, reject })
      this.worker.postMessage({ id, req })
    })
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.worker.terminate()
    for (const w of this.waiting.values()) w.reject(new BuildCancelled())
    this.waiting.clear()
  }
}
