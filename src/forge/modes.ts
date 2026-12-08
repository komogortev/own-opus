/**
 * Forge F0 walk / inspect switch (owner 2026-12-06 L6): headless, so the toggle and the orbit target are testable.
 * Walk = the 1.8 m figure on foot round the asset; Tab within reach of the asset's ground footprint = inspect, an orbit
 * camera on the centre of the asset's whole bounds; Tab again = back on foot where he stood. (Owner L70: Tab switches
 * the views; E is 'use': press a button, leave a seat.)
 */
import { Box3, Vector3 } from 'three'

export type BenchMode = 'walk' | 'inspect'

/** How close (m, feet to the footprint box) E works `[proposal]`. */
export const REACH_M = 6

/** The orbit camera for a whole asset: target its bounds centre, start where the box fits, reach past the wide preset. */
export interface OrbitSeat {
  target: Vector3
  distance: number
  maxDistance: number
}

export function orbitSeat(whole: Box3, fovDeg: number, aspect: number): OrbitSeat {
  const target = whole.getCenter(new Vector3())
  const radius = whole.getSize(new Vector3()).length() / 2
  const vf = (fovDeg * Math.PI) / 360
  const hf = Math.atan(Math.tan(vf) * aspect)
  const distance = (radius / Math.sin(Math.min(vf, hf))) * 1.04 // the wide preset's fit (bench.ts `fit`)
  return { target, distance, maxDistance: distance * 1.6 }
}

export class ModeSwitch {
  mode: BenchMode = 'walk'
  seat: OrbitSeat | null = null

  /** Within reach of the footprint (distance from the feet to the box, m). */
  inReach(feet: Vector3, footprint: Box3): boolean {
    return !footprint.isEmpty() && footprint.distanceToPoint(feet) <= REACH_M
  }

  /** Tab pressed: walk → inspect when in reach (returns the seat), inspect → walk always. Returns whether it switched. */
  toggle(feet: Vector3, footprint: Box3, whole: Box3, fovDeg: number, aspect: number): boolean {
    if (this.mode === 'inspect') {
      this.mode = 'walk'
      this.seat = null
      return true
    }
    if (!this.inReach(feet, footprint) || whole.isEmpty()) return false
    this.mode = 'inspect'
    this.seat = orbitSeat(whole, fovDeg, aspect)
    return true
  }

  hint(feet: Vector3, footprint: Box3): string {
    if (this.mode === 'inspect') return 'Tab walk · click use · drag orbit · wheel zoom'
    return this.inReach(feet, footprint) ? 'Tab inspect · E use · WASD walk · click to look, Esc frees the mouse' : 'E use · WASD walk · click to look, Esc frees the mouse · Shift run'
  }
}
