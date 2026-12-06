/**
 * Planet detail streaming, driven by the proximity signal.
 *
 * Per planet and per level above `low`, two bands (thresholds T from `LOD_THRESHOLDS`):
 *
 *   prefetch:L   predictive, enter at T × PREFETCH_FACTOR, leave below T × EVICT_FACTOR
 *   show:L       enter at T, leave below T × LOD_HYSTERESIS
 *
 * prefetch enter → request a build (worker); prefetch leave → evict (dispose the mesh, or drop a
 * build still in flight). show bands pick the target level; the level drawn is the highest READY
 * level at or below the target, so the tick path never builds a mesh. `low` is built
 * synchronously on `add` and never evicted: there is always something to draw.
 *
 * Order of the band edges along the screen fraction, for one level:
 *   evict (0.25 T) < prefetch (0.5 T) < show-leave (0.8 T) < show (T)
 * A level is therefore always hidden before it is evicted, and re-approaching after an eviction
 * starts a fresh build well before it is needed again.
 */
import type { Group } from 'three'
import { buildMesh, meshFromBuffers, type PlanetMesh } from '../prefabs/planet/buildMesh'
import type { PlanetBuildService } from '../prefabs/planet/buildService'
import type { PlanetDescriptor, PlanetParams } from '../prefabs/planet/types'
import { LOD_HYSTERESIS, LOD_THRESHOLDS, type LodLevel } from './system/planetLod'
import type { BandEvent, BandSpec } from './proximity'

export const PREFETCH_FACTOR = 0.5
export const EVICT_FACTOR = 0.25

const ORDER: readonly LodLevel[] = ['low', 'mid', 'high']
const STREAMED = ['mid', 'high'] as const

export const PLANET_DETAIL_BANDS: readonly BandSpec[] = STREAMED.flatMap((l): BandSpec[] => [
  { id: `prefetch:${l}`, enter: LOD_THRESHOLDS[l] * PREFETCH_FACTOR, exit: LOD_THRESHOLDS[l] * EVICT_FACTOR, predictive: true },
  { id: `show:${l}`, enter: LOD_THRESHOLDS[l], exit: LOD_THRESHOLDS[l] * LOD_HYSTERESIS },
])

interface LevelSlot {
  state: 'pending' | 'ready'
  mesh?: PlanetMesh
  ticket: number
}

interface StreamedBody {
  id: string
  seed: number | string
  params: PlanetParams
  group: Group
  slots: Map<LodLevel, LevelSlot>
  showBands: Set<LodLevel>
  shown: LodLevel
  shownMesh: PlanetMesh
}

export interface BodyDetail {
  shown: LodLevel
  target: LodLevel
  ready: LodLevel[]
  pending: LodLevel[]
}

export interface StreamerStats {
  /** Meshes created (including `low`). */
  built: number
  /** Meshes disposed. */
  disposed: number
  /** built − disposed. */
  live: number
  /** Builds requested but not yet back. */
  pending: number
  /** Builds that came back after their level was evicted (buffers dropped, no GPU upload). */
  dropped: number
  /** Main-thread ms to turn returned buffers into a mesh: last and worst. */
  assembleMs: { last: number; max: number }
}

export interface DetailStreamerOptions {
  /** false disables eviction (test control: the evict check must then fail). Default true. */
  evict?: boolean
  /** Called after any level becomes ready or is evicted (HUD refresh). */
  onChange?: (bodyId: string) => void
}

export class DetailStreamer {
  private bodies = new Map<string, StreamedBody>()
  private nextTicket = 1
  private disposed = false
  private readonly evictEnabled: boolean
  private readonly onChange?: (bodyId: string) => void
  private counts = { built: 0, disposed: 0, dropped: 0 }
  private assemble = { last: 0, max: 0 }

  constructor(
    private readonly service: PlanetBuildService,
    opts: DetailStreamerOptions = {},
  ) {
    this.evictEnabled = opts.evict ?? true
    this.onChange = opts.onChange
  }

  /** Registers a planet and draws its `low` mesh into `group` at once. */
  add(id: string, desc: PlanetDescriptor, seed: number | string, params: PlanetParams, group: Group): void {
    if (this.bodies.has(id)) throw new Error(`body ${id} already streamed`)
    const low = buildMesh(desc, 'low')
    this.counts.built++
    group.add(low.mesh)
    this.bodies.set(id, {
      id,
      seed,
      params,
      group,
      slots: new Map([['low', { state: 'ready', mesh: low, ticket: 0 }]]),
      showBands: new Set(),
      shown: 'low',
      shownMesh: low,
    })
  }

  /** Feed one proximity event. Bands this streamer does not own are ignored. */
  handle(e: BandEvent): void {
    const b = this.bodies.get(e.bodyId)
    if (!b || this.disposed) return
    const [kind, lvl] = e.band.split(':') as [string, LodLevel]
    if (!STREAMED.includes(lvl as (typeof STREAMED)[number])) return
    if (kind === 'prefetch') {
      if (e.inside) this.request(b, lvl)
      else if (this.evictEnabled) this.evict(b, lvl)
    } else if (kind === 'show') {
      if (e.inside) {
        b.showBands.add(lvl)
        this.request(b, lvl) // defensive: show without a prior prefetch (e.g. teleport inside)
      } else b.showBands.delete(lvl)
      this.sync(b)
    }
  }

  levelOf(id: string): LodLevel | undefined {
    return this.bodies.get(id)?.shown
  }

  detail(id: string): BodyDetail | undefined {
    const b = this.bodies.get(id)
    if (!b) return undefined
    const ready: LodLevel[] = []
    const pending: LodLevel[] = []
    for (const l of ORDER) {
      const s = b.slots.get(l)
      if (s?.state === 'ready') ready.push(l)
      else if (s?.state === 'pending') pending.push(l)
    }
    return { shown: b.shown, target: this.target(b), ready, pending }
  }

  stats(): StreamerStats {
    let pending = 0
    for (const b of this.bodies.values()) for (const s of b.slots.values()) if (s.state === 'pending') pending++
    return {
      ...this.counts,
      live: this.counts.built - this.counts.disposed,
      pending,
      assembleMs: { ...this.assemble },
    }
  }

  /** Disposes every mesh. Builds still in flight are dropped when they land. */
  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    for (const b of this.bodies.values()) {
      for (const s of b.slots.values()) if (s.mesh) this.free(s.mesh)
      b.slots.clear()
    }
    this.bodies.clear()
  }

  private target(b: StreamedBody): LodLevel {
    for (let i = ORDER.length - 1; i > 0; i--) if (b.showBands.has(ORDER[i])) return ORDER[i]
    return 'low'
  }

  private request(b: StreamedBody, level: LodLevel): void {
    if (b.slots.has(level)) return
    const ticket = this.nextTicket++
    b.slots.set(level, { state: 'pending', ticket })
    this.service.build({ seed: b.seed, params: b.params, detail: level }).then(
      (buffers) => {
        const slot = b.slots.get(level)
        if (this.disposed || !slot || slot.ticket !== ticket) {
          this.counts.dropped++
          return
        }
        const t0 = performance.now()
        slot.mesh = meshFromBuffers(buffers)
        slot.state = 'ready'
        this.counts.built++
        const ms = performance.now() - t0
        this.assemble.last = ms
        this.assemble.max = Math.max(this.assemble.max, ms)
        this.sync(b)
        this.onChange?.(b.id)
      },
      () => {
        const slot = b.slots.get(level)
        if (slot && slot.ticket === ticket) b.slots.delete(level)
      },
    )
  }

  private evict(b: StreamedBody, level: LodLevel): void {
    if (level === 'low') return
    const slot = b.slots.get(level)
    if (!slot) return
    b.slots.delete(level) // a pending build now lands on a stale ticket and is dropped
    this.sync(b) // move the view off this level first if it was drawn
    if (slot.mesh) this.free(slot.mesh)
    this.onChange?.(b.id)
  }

  /** Draws the highest ready level at or below the target. */
  private sync(b: StreamedBody): void {
    const t = ORDER.indexOf(this.target(b))
    let pick: LodLevel = 'low'
    for (let i = t; i >= 0; i--) {
      if (b.slots.get(ORDER[i])?.state === 'ready') {
        pick = ORDER[i]
        break
      }
    }
    const next = b.slots.get(pick)!.mesh!
    if (next === b.shownMesh) return
    b.group.remove(b.shownMesh.mesh)
    b.group.add(next.mesh)
    b.shownMesh = next
    b.shown = pick
  }

  private free(m: PlanetMesh): void {
    m.dispose()
    this.counts.disposed++
  }
}
