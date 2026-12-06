/**
 * Proximity signal: the viewer's (player's) nearness to each body, turned into band enter/leave
 * events. One signal, several consumers: the detail streamer (preload / show / evict) now; surface
 * colliders (S3) and layer handover (S4) later.
 *
 * Two metric families, chosen per band (`BandSpec.metric`):
 *
 * - `screen` (default): screen fraction (radius over half the view height), so one band table
 *   works for a moon and a gas giant. Higher = nearer. Entered when the metric reaches `enter`,
 *   left only when it falls below `exit` (exit ≤ enter).
 * - `distance` / `altitude`: centre distance, or distance above the radius, divided by `scale`
 *   (`unit` = layer units, `radius`, or `soi` = the body's `soiRadius`). Lower = nearer. Entered
 *   when the metric is at or below `enter`, left only when it rises above `exit` (exit ≥ enter).
 *   A body without `soiRadius` is never inside an `soi`-scaled band.
 *
 * Either way the hysteresis gap keeps a viewer hovering at a boundary from toggling every step.
 *
 * A `predictive` band reads the nearer of (now, ahead): `ahead` is the measure at the distance the
 * viewer will be in `lookaheadS` seconds at its current closing speed. Fast approach → earlier
 * entry, which is what a preload needs. Closing speed comes from distance deltas between updates, so the
 * tracker needs no velocity input; `resetMotion()` forgets it after a teleport.
 *
 * Three-free: positions are any {x, y, z}.
 */
import { screenFraction } from './system/planetLod'

export interface Vec3 {
  x: number
  y: number
  z: number
}

export type BandMetric = 'screen' | 'distance' | 'altitude'
export type BandScale = 'unit' | 'radius' | 'soi'

export interface BandSpec {
  id: string
  /** Default `screen`. See the file header for the direction of each metric. */
  metric?: BandMetric
  /** Divisor for `distance` / `altitude`. Default `unit`. Ignored by `screen`. */
  scale?: BandScale
  /** Threshold at which the band is entered (screen: ≥ enter; distance/altitude: ≤ enter). */
  enter: number
  /** Threshold past which the band is left (screen: exit ≤ enter; distance/altitude: exit ≥ enter). */
  exit: number
  /** Read the nearer of (now, ahead) instead of now. */
  predictive?: boolean
}

export interface ProximityBody {
  id: string
  position: Vec3
  radius: number
  /** Sphere of influence, same units as `radius`. Needed only by `soi`-scaled bands. */
  soiRadius?: number
}

export interface Viewer {
  position: Vec3
  fovDeg: number
}

export interface BandEvent {
  bodyId: string
  band: string
  inside: boolean
}

/** Per-body snapshot, JSON-safe. Distances in the caller's units. */
export interface BodyProximity {
  id: string
  distance: number
  /** distance − radius (negative inside the sphere). */
  altitude: number
  fraction: number
  aheadFraction: number
  /** Units per second toward the body (negative = receding). */
  closingSpeed: number
  bands: string[]
}

interface BodyState {
  distance: number
  aheadDist: number
  radius: number
  closing: number
  fraction: number
  ahead: number
  inside: Set<string>
}

export class ProximityTracker {
  private state = new Map<string, BodyState>()
  private listeners = new Set<(e: BandEvent) => void>()

  constructor(
    readonly bands: readonly BandSpec[],
    readonly lookaheadS = 1.5,
  ) {
    for (const b of bands) {
      if ((b.metric ?? 'screen') === 'screen') {
        if (!(b.exit <= b.enter)) throw new Error(`band ${b.id}: exit ${b.exit} must be ≤ enter ${b.enter}`)
      } else if (!(b.exit >= b.enter)) {
        throw new Error(`band ${b.id}: ${b.metric} exit ${b.exit} must be ≥ enter ${b.enter}`)
      }
    }
  }

  /** Subscribe to band changes. Returns the unsubscribe function. */
  on(fn: (e: BandEvent) => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  /**
   * Re-measures every body, emits band changes to listeners and returns them in order.
   * `dt` = seconds since the previous update; 0 (or ≤ 0) means "no motion information".
   */
  update(viewer: Viewer, bodies: readonly ProximityBody[], dt: number): BandEvent[] {
    const events: BandEvent[] = []
    const v = viewer.position
    for (const b of bodies) {
      const dist = Math.hypot(b.position.x - v.x, b.position.y - v.y, b.position.z - v.z)
      let s = this.state.get(b.id)
      if (!s) {
        s = { distance: NaN, aheadDist: NaN, radius: b.radius, closing: 0, fraction: 0, ahead: 0, inside: new Set() }
        this.state.set(b.id, s)
      }
      const closing = dt > 0 && Number.isFinite(s.distance) ? (s.distance - dist) / dt : 0
      const fraction = screenFraction(b.radius, dist, viewer.fovDeg)
      const aheadDist = Math.max(0, dist - Math.max(0, closing) * this.lookaheadS)
      const ahead = screenFraction(b.radius, aheadDist, viewer.fovDeg)
      s.distance = dist
      s.aheadDist = aheadDist
      s.radius = b.radius
      s.closing = closing
      s.fraction = fraction
      s.ahead = ahead

      for (const band of this.bands) {
        const was = s.inside.has(band.id)
        let now: boolean
        if ((band.metric ?? 'screen') === 'screen') {
          const m = band.predictive ? Math.max(fraction, ahead) : fraction
          now = was ? m >= band.exit : m >= band.enter
        } else {
          const m = lengthMetric(band, b, band.predictive ? Math.min(dist, aheadDist) : dist)
          now = was ? m <= band.exit : m <= band.enter
        }
        if (now === was) continue
        if (now) s.inside.add(band.id)
        else s.inside.delete(band.id)
        events.push({ bodyId: b.id, band: band.id, inside: now })
      }
    }
    for (const e of events) for (const fn of this.listeners) fn(e)
    return events
  }

  /** Forget closing speeds (after a teleport). Band membership is kept. */
  resetMotion(): void {
    for (const s of this.state.values()) {
      s.distance = NaN
      s.closing = 0
    }
  }

  get(id: string): BodyProximity | undefined {
    const s = this.state.get(id)
    if (!s) return undefined
    return {
      id,
      distance: s.distance,
      altitude: s.distance - s.radius,
      fraction: s.fraction,
      aheadFraction: s.ahead,
      closingSpeed: s.closing,
      bands: [...s.inside],
    }
  }

  has(id: string, band: string): boolean {
    return this.state.get(id)?.inside.has(band) ?? false
  }
}

/** `distance` / `altitude` band metric; NaN (never inside) when an `soi` scale has no `soiRadius`. */
function lengthMetric(band: BandSpec, b: ProximityBody, dist: number): number {
  const len = band.metric === 'altitude' ? dist - b.radius : dist
  switch (band.scale ?? 'unit') {
    case 'unit':
      return len
    case 'radius':
      return len / b.radius
    case 'soi':
      return b.soiRadius && b.soiRadius > 0 ? len / b.soiRadius : NaN
  }
}
