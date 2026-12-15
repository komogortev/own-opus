/**
 * A speed as a share of the top speed allowed here and now (readouts R1, `docs/research/flight-readouts.md` F1 a): the
 * fill of the speed gauge (`ui/speedGauge.ts`). Pure.
 */
import type { Vector3 } from 'three'

/**
 * The Tern's fill: her velocity relative to what she steers by, against the limit her steering uses (`Ship.update`).
 * With `rHat` (locked to a body) her radial part runs to `cap` outward and `capDown` inward (the Tern's V: only her way
 * down is fast), the rest to `capAcross`; the limit is that ellipsoid and the fill its norm. Without, one cap in every
 * direction. 0 for a cap of 0.
 */
export function shipFill(vRel: Vector3, cap: number, capAcross: number, rHat: Vector3 | null, capDown = cap, capUp = cap): number {
  if (!(cap > 0)) return 0
  if (!rHat || !(capAcross > 0) || !(capDown > 0) || !(capUp > 0)) return vRel.length() / cap
  const vr = vRel.dot(rHat)
  const vt = Math.sqrt(Math.max(0, vRel.lengthSq() - vr * vr))
  return Math.hypot(vr / (vr < 0 ? capDown : capUp), vt / capAcross)
}

/** On foot: the walker's steered speed against its walk speed × a boost (the gauge passes the run boost always). */
export function walkFill(speed: number, walkSpeed: number, boost: number): number {
  const max = walkSpeed * boost
  return max > 0 ? speed / max : 0
}
