/**
 * PLAN S4 H4.6 (`docs/plans/s4-handover.md`): the Tern's grounds, one descent view per planet. Her ship flies in the
 * star's frame (`stationInSystem`) and its SOI bands lock her to a planet and release her between them; the view of the
 * planet she is locked to is the active one: its ground is the ship's (`Ship.ground`: the cap, the keep, touchdown) and
 * the near pass draws it. Between planets there is none, and the system pass draws the sky.
 *
 * A planet's surface part is asked for when she first locks to it (owner 2026-12-13: "Own part, built on SOI entry"):
 * well above the height where the near pass starts, so its tiles stream before they are drawn. Every part is kept for
 * the flight back (the world keeps it, `world/surfacePart.ts`).
 */
import type { Attractor } from '@/layers/system/SystemLayer'
import type { SurfaceLayer } from '@/layers/surface/SurfaceLayer'
import type { BenchPilot } from '@/forge/pilot'
import type { HullPoints } from '@/vehicles/vesselHull'
import type { UniverseFrames } from '@/universe/station'
import { DescentView } from './descentView'

/** A body's surface layer by its index in `systemBodies` (planets, then moons): the world's surface part, or a fixture's. */
export type SurfaceSource = (planetIndex: number) => Promise<SurfaceLayer>

export class PlanetViews {
  private readonly views = new Map<string, DescentView>()
  private readonly loads = new Map<string, Promise<DescentView | undefined>>()
  private disposed = false
  /** The view of the planet she is locked to, once its surface is in; none between planets. */
  active: DescentView | undefined
  /** Surfaces asked for (each planet once at most). */
  asked = 0
  /** Called when the active view changes (the helm moves its near pass and step-out to it). */
  onActive?: (view: DescentView | undefined) => void

  constructor(
    private readonly pilot: BenchPilot,
    private readonly frames: UniverseFrames,
    private readonly stationId: string,
    private readonly source: SurfaceSource,
    private readonly now: () => number,
    private readonly hull?: HullPoints,
    /**
     * H4.6b: locked to a planet, its moons' surfaces are asked for too (default), so a moon's ground is in long before
     * she reaches its small SOI (toy: 1.5 km over the Moon, below `PRELOAD_AT_M`). False = the known positive: a moon's
     * asked for only at its SOI entry.
     */
    private readonly prefetchMoons = true,
  ) {
    const ship = pilot.ship
    const before = ship.onFrameChange
    ship.onFrameChange = (frame, from) => {
      before?.(frame, from)
      if (!this.disposed) this.follow(frame)
    }
    this.unhook = () => {
      if (ship.onFrameChange) ship.onFrameChange = before
    }
    this.follow(ship.frame)
  }

  /** The view of planet `id`, when its surface is in. */
  view(id: string): DescentView | undefined {
    return this.views.get(id)
  }

  /** Asks for planet `id`'s surface (once) and resolves with its view. */
  load(id: string): Promise<DescentView | undefined> {
    const had = this.loads.get(id)
    if (had) return had
    const i = this.frames.bodies.findIndex((p) => p.id === id) // H4.6b: a moon too, after the planets
    if (i < 0) return Promise.resolve(undefined)
    this.asked++
    const p = this.source(i).then((surface): DescentView | undefined => {
      if (this.disposed) return undefined
      // its constructor attaches its ground; only the planet she is locked to holds the ship's (review of H4.6: a part
      // that came in while she was back at another planet left her with none)
      const kept = this.pilot.ship.ground
      const v = new DescentView(surface, this.pilot, this.frames, this.stationId, this.frames.bodies[i]!, this.now, this.hull)
      this.pilot.ship.ground = kept
      this.views.set(id, v)
      if (this.pilot.ship.frame?.id === id) this.follow(this.pilot.ship.frame)
      return v
    }).catch((e: unknown) => {
      console.warn(`[planet views] no surface for ${id}:`, e)
      return undefined
    })
    this.loads.set(id, p)
    return p
  }

  private follow(frame: Attractor | null): void {
    const next = frame ? this.views.get(frame.id) : undefined
    if (frame && !next) void this.load(frame.id)
    const moon = frame && this.prefetchMoons ? this.frames.planets.find((p) => p.id === frame.id)?.moon : undefined
    if (moon) void this.load(moon.id)
    if (next === this.active) return
    this.active?.detach()
    this.active = next
    if (next) next.attach()
    else this.pilot.ship.ground = null
    this.onActive?.(next)
  }

  private readonly unhook: () => void

  /** The planet she is under: the active view's (its sky and sun in the station scene, H4.6). */
  get planetId(): string | undefined {
    return this.active?.planetId
  }

  dispose(): void {
    this.disposed = true
    this.unhook()
    for (const v of this.views.values()) v.dispose()
    this.views.clear()
    this.active = undefined
  }
}
