/**
 * The station's mass and its pull (owner 2026-12-07: "Do we have a mass assigned to station so it could generate its own
 * gravitational field? Perhaps we should on some threshold or direct assignment. The station should pull towards all the
 * large objects at a slow speed, though, according to mass."). Plain maths, three-free; the figures the decision quotes
 * come from here and `stationGravity.test.ts` holds them.
 *
 *  - Reading (owner, "(a) Station pulls ships (Recommended)"): the station pulls smaller nearby objects (ships, the
 *    Tern) toward itself, gently, by its mass. It is NOT pulled back: its orbit stays on rails (the frame tree,
 *    `station.ts`), which already is "pulled toward the large bodies" as a Kepler orbit round planet-a.
 *  - Mass (owner, "1 % of planet-a (Recommended)"): assigned directly, as a fraction of the parent planet's mass, so
 *    μ_station = fraction × g·R² of the parent. A real station (~1e9 kg) would pull ~1e-5 m/s² at 100 m: invisible, so
 *    the mass is game-scaled. A size threshold (anything above N kg pulls) waits for a second massive man-made object.
 *  - No sphere of influence: the station never takes a vessel's frame lock (the planet keeps it); its pull is a
 *    perturbation a vessel adds on top of its frame body's gravity.
 *  - Softened (Plummer) inside the ring, so the pull has no spike at the hull and is zero at the centre.
 */
import type { StationSpec } from './station'

type V3 = readonly [number, number, number]

/** The station's mass as a fraction of its parent planet's (owner 2026-12-07: "1 % of planet-a (Recommended)"). */
export const STATION_MASS_FRACTION = 0.01

/** Softening length, m: the technical ring's radius (`stationShape.ts` `RING.r`), the station's own size. */
export const STATION_SOFTENING_M = 300

/** The parent planet's μ = g·R², m³/s² (the same μ the station's orbit period comes from). */
export function parentMu(spec: Pick<StationSpec, 'parent'>): number {
  return spec.parent.surfaceGravity * spec.parent.radiusM * spec.parent.radiusM
}

/** The station's G·M, m³/s². */
export function stationMu(spec: Pick<StationSpec, 'parent'>, fraction = STATION_MASS_FRACTION): number {
  return fraction * parentMu(spec)
}

/**
 * The station's pull on a vessel at `rel` (vessel minus station, m), m/s², into `out`: a softened point mass,
 * a = −μ·rel / (|rel|² + ε²)^(3/2). Far out it is μ/r²; at the centre it is 0; its peak is 2μ / (3√3·ε²) at r = ε/√2.
 */
export function stationPull(rel: V3, mu: number, out: [number, number, number] = [0, 0, 0], eps = STATION_SOFTENING_M): [number, number, number] {
  const r2 = rel[0] * rel[0] + rel[1] * rel[1] + rel[2] * rel[2] + eps * eps
  const k = -mu / (r2 * Math.sqrt(r2))
  out[0] = k * rel[0]
  out[1] = k * rel[1]
  out[2] = k * rel[2]
  return out
}

/** Magnitude of `stationPull` at distance r, m/s². */
export function stationPullAt(r: number, mu: number, eps = STATION_SOFTENING_M): number {
  return (mu * r) / (r * r + eps * eps) ** 1.5
}

/**
 * Time to fall from rest at r0 to the centre of an unsoftened point mass, s: (π/2)·√(r0³ / 2μ). The design figure for
 * "slow": a vessel left alone 3 km out, with nothing else pulling, falls in over minutes.
 */
export function isolatedFallTime(r0: number, mu: number): number {
  return (Math.PI / 2) * Math.sqrt((r0 * r0 * r0) / (2 * mu))
}

/**
 * Distance from the station inside which its pull beats the parent planet's tide across that distance, m: μ_s/r² =
 * 2·μ_p·r/R³ at the station's orbit radius R, so r = (μ_s·R³ / 2μ_p)^(1/3). Outside it the planet's tide (the orbit's
 * own dynamics) moves a nearby vessel more than the station does (measured 2026-12-07: 25× at 3 km).
 */
export function tideBalanceRadius(muStation: number, muParent: number, orbitRadius: number): number {
  return Math.cbrt((muStation * orbitRadius ** 3) / (2 * muParent))
}

/** The tidal acceleration across distance d at orbit radius R round a body of μ, m/s² (the radial, strongest term). */
export function tideAt(d: number, muParent: number, orbitRadius: number): number {
  return (2 * muParent * d) / orbitRadius ** 3
}
