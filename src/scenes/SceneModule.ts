import { BaseModule } from '@/vendor/engine-core'

// ---------------------------------------------------------------------------
// Resource accounting (L0 leak check, PLAN §4 L0)
//
// Contract: a scene module that owns anything needing disposal (GPU geometry,
// textures, timers, listeners, DOM nodes) allocates it through `track()`; the
// `dispose` callback runs when the module unmounts. `resources()` reports
// { allocated, disposed }; after unmount the two must be equal.
//
// Every tracked handle is also counted in the global `resourceLedger`, so the
// leak check measures live handles across all scenes against a baseline
// without trusting one module's self-report. When S1 adds a Three.js renderer,
// geometry/texture creation goes through `track()` and the check is cross-read
// against `renderer.info.memory`.
// ---------------------------------------------------------------------------

export interface ResourceCounts {
  allocated: number
  disposed: number
}

export interface ResourceReporter {
  resources(): ResourceCounts
}

export function isResourceReporter(m: unknown): m is ResourceReporter {
  return typeof (m as ResourceReporter | null)?.resources === 'function'
}

// The ledger lives in `world/` (the universe runtime counts its parts in it too); re-exported for the scenes.
import { resourceLedger } from '@/world/ledger'
export { ResourceLedger, resourceLedger } from '@/world/ledger'

/**
 * Base class for registry scenes. Subclasses allocate through `track()`;
 * `unmount()` disposes every handle still open, after `onUnmount()` runs, newest first.
 */
export abstract class SceneModule extends BaseModule implements ResourceReporter {
  private openHandles = new Map<number, { kind: string; dispose: () => void }>()
  private nextHandle = 1
  private counts: ResourceCounts = { allocated: 0, disposed: 0 }

  resources(): ResourceCounts {
    return { ...this.counts }
  }

  /** Register a resource; `dispose` runs on release or on unmount. Returns a release fn. */
  protected track(kind: string, dispose: () => void): () => void {
    const handle = this.nextHandle++
    this.openHandles.set(handle, { kind, dispose })
    this.counts.allocated++
    resourceLedger.open(kind)
    return () => this.release(handle)
  }

  /** Count a resource that has no disposer: it stays live forever. Test scenes only. */
  protected leak(kind: string): void {
    this.counts.allocated++
    resourceLedger.open(kind)
  }

  private release(handle: number): void {
    const entry = this.openHandles.get(handle)
    if (!entry) return
    this.openHandles.delete(handle)
    entry.dispose()
    this.counts.disposed++
    resourceLedger.close(entry.kind)
  }

  override async unmount(): Promise<void> {
    await super.unmount()
    // Reverse allocation order (a stack): what was opened last depends on what came before it.
    for (const handle of [...this.openHandles.keys()].reverse()) this.release(handle)
  }
}
