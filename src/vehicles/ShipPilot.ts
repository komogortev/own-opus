/**
 * Ship autopilot: "fly to planet-x" as thrust input, so it obeys the same speed cap, thrust limit
 * and frame lock as a human pilot. It flies at the target, climbing out of any other body's SOI
 * first, and lets go once the ship is locked to the target within `releaseFactor` × radius. After
 * that the ship has no input, so whatever happens next (capture) is the orbit assist's doing.
 *
 * Aim: the target's position one lead-time ahead, with its velocity estimated from position deltas
 * (planets are kinematic; no velocity is published).
 */
import { Vector3 } from 'three'
import type { Attractor } from '@/layers/system/SystemLayer'
import type { Ship, ShipInput } from './Ship'

const _to = new Vector3()
const _away = new Vector3()

export class ShipPilot {
  /** Input handed to the ship this step. */
  readonly input: ShipInput = { thrust: new Vector3() }
  done = false
  private lastTarget = new Vector3()
  private targetVel = new Vector3()
  private primed = false

  constructor(
    readonly target: Attractor,
    readonly releaseFactor = 3,
  ) {}

  /** Computes this step's input. Returns null once released (the pilot is done). */
  steer(ship: Ship, dt: number): ShipInput | null {
    if (this.done) return null
    const t = this.target
    if (this.primed && dt > 0) this.targetVel.subVectors(t.position, this.lastTarget).divideScalar(dt)
    this.lastTarget.copy(t.position)
    this.primed = true

    if (ship.frame === t) {
      if (ship.rel.length() <= t.radius * this.releaseFactor) {
        this.done = true
        this.input.thrust.set(0, 0, 0)
        return null
      }
      // In the target's frame its motion is already carried; fly at the centre.
      this.input.thrust.copy(ship.rel).negate().normalize()
      return this.input
    }

    _to.subVectors(t.position, ship.worldPosition)
    const lead = Math.min(10, _to.length() / Math.max(1, ship.cap))
    _to.addScaledVector(this.targetVel, lead).normalize()
    const f = ship.frame
    if (f && f !== t) {
      // Leaving another body: bend away from it so the straight line cannot cut through it.
      _away.copy(ship.rel).normalize()
      const into = -_to.dot(_away)
      if (into > 0) _to.addScaledVector(_away, 1.5 * into + 0.5).normalize()
    }
    this.input.thrust.copy(_to)
    return this.input
  }
}
