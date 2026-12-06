/**
 * What each deck sees of the planet through its window strip (exterior r2, owner 2026-12-05: "It's visible only from the
 * roof deck, and I want it to be visible from all decks"). Plain maths in station-local metres (`stationShape.ts`:
 * +y up under the artificial gravity, facet k's outward normal at bearing 2πk/16 from +z toward +x).
 *
 * The model:
 *  - The planet is a disc of angular radius asin(R / r) round its centre's direction in the station's frame. For an
 *    attitude locked to the orbit (cap-nadir and its tilts) that direction is FIXED in the station's frame, so a facet
 *    either sees the planet the whole orbit or never: the share of the strip is the measure, not the share of time.
 *  - A tilt of θ turns the cap θ off nadir (about the station's local x), so the planet's centre stands at elevation
 *    90° − θ over the facet at bearing 0 (θ = 0: overhead, today's cap-nadir; θ = 90°: on the horizon).
 *  - A deck's facet sees a point of the disc when a sight line from an eye 1.6 m over the floor, standing `standM` from
 *    the glass, passes through the strip (`WINDOW`: sill 0.8 – head 4.9 m since Q140) no more than 60° off the facet's normal sideways.
 *  - The roof: deck 3's ceiling opens to the glazed cap (radius 34 m at y 44); from the atrium's middle the cap shows
 *    the sky within atan(34 / (44 − 19.6)) ≈ 54° of the zenith.
 *  - The technical ring (y 2.8 ± 7 m, 300 m out) hides a thin band at deck 1's horizon (counted at every bearing; it
 *    covers 82 %); a wider lower drum's roof (the ledge; none since Q126's one drum) hides downward views (`ledgeHides`); wings, spokes
 *    and docks are not modelled (thin slices at 8 bearings).
 */
import { CORE, DECK_DRUMS, DECK_PITCH, HULL_T, RING, SIDES, WINDOW, outerApothem, vertexRadius, type DeckDrum } from './stationShape'

export const EYE_M = 1.6
/** Sideways limit of a comfortable look through a facet, rad. */
export const SIDE_LIMIT = (60 * Math.PI) / 180
/** The roof's view cone round +y, from the atrium's middle on deck 3, rad. */
export const ROOF_HALF_ANGLE = Math.atan(CORE.capRadius / (CORE.coneTop - (3 * DECK_PITCH + EYE_M)))

export type V3 = [number, number, number]

/** The planet's centre direction in the station's frame for a cap tilted `tiltDeg` off nadir (toward bearing 0). */
export function planetDirection(tiltDeg: number): V3 {
  const t = (tiltDeg * Math.PI) / 180
  return [0, Math.cos(t), Math.sin(t)]
}

/** Unit directions sampling a disc of angular radius `alpha` round `c`: its centre and 4 rings × 32 bearings. */
export function discSamples(c: V3, alpha: number): V3[] {
  const [cx, cy, cz] = c
  const a: V3 = Math.abs(cy) < 0.9 ? [0, 1, 0] : [1, 0, 0]
  let u: V3 = [cy * a[2] - cz * a[1], cz * a[0] - cx * a[2], cx * a[1] - cy * a[0]]
  const ul = Math.hypot(...u)
  u = [u[0] / ul, u[1] / ul, u[2] / ul]
  const v: V3 = [cy * u[2] - cz * u[1], cz * u[0] - cx * u[2], cx * u[1] - cy * u[0]]
  const out: V3[] = [c]
  for (const f of [0.25, 0.5, 0.75, 1]) {
    const s = Math.sin(f * alpha)
    const k = Math.cos(f * alpha)
    for (let i = 0; i < 32; i++) {
      const b = (i / 32) * 2 * Math.PI
      const cb = Math.cos(b)
      const sb = Math.sin(b)
      out.push([k * cx + s * (cb * u[0] + sb * v[0]), k * cy + s * (cb * u[1] + sb * v[1]), k * cz + s * (cb * u[2] + sb * v[2])])
    }
  }
  return out
}

/** Elevation band (rad) the technical ring's modules fill from deck `d`'s eye at the hull. */
export function ringBand(d: number): [number, number] {
  const eye = d * DECK_PITCH + EYE_M
  const near = RING.r - RING.module[2] / 2
  return [Math.atan2(RING.y - RING.module[1] / 2 - eye, near), Math.atan2(RING.y + RING.module[1] / 2 - eye, near)]
}

/** Does deck `d`'s facet `k` show direction `p` to an eye `standM` from the glass? */
export function facetSees(d: number, k: number, p: V3, standM: number): boolean {
  const b = (k * 2 * Math.PI) / SIDES
  const nx = Math.sin(b)
  const nz = Math.cos(b)
  const out = p[0] * nx + p[2] * nz
  const side = -p[0] * nz + p[2] * nx
  if (out <= 0 || Math.abs(Math.atan2(side, out)) > SIDE_LIMIT) return false
  const h = EYE_M + (standM * p[1]) / out // where the sight line meets the glass, over the floor
  if (h < WINDOW.sill || h > WINDOW.head) return false
  const el = Math.atan2(p[1], Math.hypot(p[0], p[2]))
  const [lo, hi] = ringBand(d)
  if (el > lo && el < hi) return false
  return !ledgeHides(d, p, out)
}

/**
 * A wider lower drum's roof (the ledge round the decks above it, y = drums[0].y1, out to its cladding) hides a sight
 * line from deck `d` in a narrower drum that drops onto it before it clears the ledge's rim (found on screen 2026-12-05:
 * from deck 2 the ledge, 1.2 m under the eye, filled every downward view). Since Q126 (one drum) there is no ledge and
 * this is always false for the built station; `drums` lets a test plant the old two-drum shape.
 */
export function ledgeHides(d: number, p: V3, outward: number, drums: readonly DeckDrum[] = DECK_DRUMS): boolean {
  const drum = drums.findIndex((r) => r.decks.includes(d))
  if (drum <= 0 || p[1] >= 0) return false
  const ledgeY = drums[0]!.y1
  const rim = vertexRadius(outerApothem(drums[0]!.apothem))
  const glass = drums[drum]!.apothem + HULL_T
  const eye = d * DECK_PITCH + EYE_M
  const horiz = Math.hypot(p[0], p[2])
  // horizontal run from the glass to the rim along this bearing (the facet's normal component carries it outward)
  const run = (rim - glass) * (horiz / Math.max(outward, 1e-6))
  const drop = (run * -p[1]) / horiz
  return drop > eye - ledgeY
}

export const roofSees = (p: V3): boolean => Math.acos(Math.max(-1, Math.min(1, p[1]))) <= ROOF_HALF_ANGLE

export interface DeckViewRow {
  deck: number | 'roof'
  /** Facets (of 16) from which some of the planet is in view; the roof counts 16 or 0. */
  facets: number
  /** Share of the disc's samples in view from the best facet (0–1). */
  bestDisc: number
}

/** Decks 1–3 (deck 0 has no hull) and the roof: their view of the planet for a tilt, a planet half-angle and a stand-off. */
export function deckView(tiltDeg: number, alpha: number, standM: number): DeckViewRow[] {
  const disc = discSamples(planetDirection(tiltDeg), alpha)
  const rows: DeckViewRow[] = []
  for (const d of [1, 2, 3]) {
    let seeing = 0
    let best = 0
    for (let k = 0; k < SIDES; k++) {
      const seen = disc.filter((p) => facetSees(d, k, p, standM)).length
      if (seen > 0) seeing++
      best = Math.max(best, seen / disc.length)
    }
    rows.push({ deck: d, facets: seeing, bestDisc: best })
  }
  const roof = disc.filter(roofSees).length / disc.length
  rows.push({ deck: 'roof', facets: roof > 0 ? SIDES : 0, bestDisc: roof })
  return rows
}
