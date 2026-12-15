/**
 * PLAN S4 slice H4.2 (`docs/plans/s4-handover.md`): a vessel that is drawn in one frame (the station's metres, where
 * the station scene keeps her group and her node on the frame tree) and flies in another (her planet's metres, where
 * the planet pulls, its altitude sets her speed cap and its sphere of influence locks her orbit).
 *
 * The planet's frame here is the planet-centred inertial one (the tree's planet frames are `inertial`: axes parallel to
 * the star frame), so a pose in it is the world pose minus the planet's position. The station frame turns (`cap-nadir`),
 * so a point fixed in it moves with the station's orbit AND its turn: `carrierVelocity` takes both, by a central
 * difference of the tree's own poses (no formula of the attitude to drift from).
 */
import { Quaternion, Vector3 } from 'three'
import type { Attractor } from '@/layers/system/SystemLayer'
import type { Keep } from './Ship'
import { makePose } from '@/universe/frames'
import { planetDescriptor, type PlanetSpec } from '@/universe/scale'
import type { UniverseFrames } from '@/universe/station'

/** How a pilot maps between the frame its ship flies in and the frame its craft is drawn in. */
export interface PilotFrame {
  /** The bodies that pull and cap her, in the flight frame. */
  attractors(): readonly Attractor[]
  /** Spheres she cannot enter, in the flight frame (the star); none when absent. */
  keeps?(): readonly Keep[]
  /** Flight frame → the craft's parent frame, in place, at the clock's time. */
  toCraft(p: Vector3, q?: Quaternion): void
  /** The craft's parent frame → flight frame, in place, at the clock's time. */
  toFlight(p: Vector3, q?: Quaternion): void
  /** A rotation (no translation) from the craft's parent frame into the flight frame, at the clock's time. */
  craftToFlightRotation(out: Quaternion): Quaternion
  /**
   * Flight-frame velocity of a point held fixed at `pCraft` in the craft's parent frame (the carrier's motion), at the
   * clock's time less `back` s (a step that ends now moves over [now − dt, now]: its mean velocity is at `back` dt/2).
   * H4.6: relative to the body `relTo` (the ship's locked frame: her velocity is relative to it), taken at the same
   * times; a planet-centred flight frame is already relative to its planet and ignores it.
   */
  carrierVelocity(pCraft: Vector3, out: Vector3, back?: number, relTo?: string): Vector3
}

/** Central-difference half step for the carrier's velocity, s: the orbit's curvature error is ≈ a·h²/6 ≈ 1e-6 m/s. */
const H = 1e-3

/** The planet as an attractor in its own centred metres (at rest at the origin). */
export function planetAttractor(spec: PlanetSpec): Attractor {
  const d = planetDescriptor(spec, 1)
  return {
    id: spec.id,
    kind: 'planet',
    position: new Vector3(),
    radius: d.radius,
    surfaceRadius: d.radius + d.maxHeight,
    soiRadius: d.soiRadius,
    mu: d.G * d.mass,
    velocity: new Vector3(),
  }
}

/**
 * The station's frame (`stationId`, drawn) inside its planet's frame (`planet`, flown), on the tree `frames`, at the
 * time `now()` returns (the world clock the station scene steps).
 */
export function stationInPlanet(frames: UniverseFrames, stationId: string, planet: PlanetSpec, now: () => number): PilotFrame {
  const attractors = [planetAttractor(planet)]
  const sp = makePose()
  const pp = makePose()
  const qInv = new Quaternion()
  const a = new Vector3()
  const b = new Vector3()
  /** The station's pose in the planet's frame at t, into `sp`. */
  const station = (t: number) => {
    frames.pose(stationId, t, sp)
    frames.pose(planet.id, t, pp)
    sp.position.sub(pp.position) // the planet frame is inertial: its axes are the star frame's
    return sp
  }
  const toFlightAt = (t: number, p: Vector3, q?: Quaternion) => {
    const s = station(t)
    p.applyQuaternion(s.quaternion).add(s.position)
    if (q) q.premultiply(s.quaternion)
  }
  return {
    attractors: () => attractors,
    toCraft(p, q) {
      const s = station(now())
      qInv.copy(s.quaternion).invert()
      p.sub(s.position).applyQuaternion(qInv)
      if (q) q.premultiply(qInv)
    },
    toFlight: (p, q) => toFlightAt(now(), p, q),
    craftToFlightRotation: (out) => out.copy(station(now()).quaternion),
    carrierVelocity(pCraft, out, back = 0) {
      const t = now() - back
      toFlightAt(t + H, a.copy(pCraft))
      toFlightAt(t - H, b.copy(pCraft))
      return out.subVectors(a, b).divideScalar(2 * H)
    },
  }
}

/**
 * PLAN S4 H4.6: the station's frame (`stationId`, drawn) inside the star-centred inertial frame (flown), every planet
 * an attractor at its place and velocity on the tree at the clock's time. The ship's own SOI bands lock her to a
 * planet's frame and release her between them (as in the S3a exit), so she can cross from one planet to the next.
 * Locked to her planet, her flight is the planet-centred one of `stationInPlanet` (the same axes, the planet's place
 * added back in doubles: 2.4e-7 m at Mars's 2.28e9 m). H4.6b: pass `frames.bodies` and the moons are attractors too
 * (owner 2026-12-14: "Yes, inside its SOI"); her bands nest (`Ship.nest`), so leaving a moon hands her back to its planet.
 */
/**
 * The star's keep, its radius × this (owner 2026-12-14: "I just got piping through the sun"; "Yes, keep her out")
 * [proposal]: 10 % over its drawn radius (toy 1.25 km), so she slides along clear of the disc she sees.
 */
export const STAR_KEEP_K = 1.1

export function stationInSystem(frames: UniverseFrames, stationId: string, planets: readonly PlanetSpec[], now: () => number, star?: { radiusM: number }): PilotFrame {
  // the star at the flight frame's origin (star-centred, inertial), held out at its keep
  const keeps: readonly Keep[] = star ? [{ position: new Vector3(), radius: star.radiusM * STAR_KEEP_K }] : []
  const attractors = planets.map(planetAttractor)
  const sp = makePose()
  const pp = makePose()
  const qInv = new Quaternion()
  const a = new Vector3()
  const b = new Vector3()
  let at = NaN
  /** Every planet's place and velocity at t (central difference of the tree's poses), once per clock time. */
  const refresh = (t: number) => {
    if (t === at) return
    at = t
    planets.forEach((p, i) => {
      const body = attractors[i]!
      frames.pose(p.id, t + H, pp)
      a.copy(pp.position)
      frames.pose(p.id, t - H, pp)
      body.velocity.subVectors(a, pp.position).divideScalar(2 * H)
      frames.pose(p.id, t, pp)
      body.position.copy(pp.position)
    })
  }
  const toFlightAt = (t: number, p: Vector3, q?: Quaternion) => {
    frames.pose(stationId, t, sp)
    p.applyQuaternion(sp.quaternion).add(sp.position)
    if (q) q.premultiply(sp.quaternion)
  }
  return {
    attractors: () => (refresh(now()), attractors),
    keeps: () => keeps,
    toCraft(p, q) {
      frames.pose(stationId, now(), sp)
      qInv.copy(sp.quaternion).invert()
      p.sub(sp.position).applyQuaternion(qInv)
      if (q) q.premultiply(qInv)
    },
    toFlight: (p, q) => toFlightAt(now(), p, q),
    craftToFlightRotation: (out) => out.copy(frames.pose(stationId, now(), sp).quaternion),
    carrierVelocity(pCraft, out, back = 0, relTo) {
      const t = now() - back
      toFlightAt(t + H, a.copy(pCraft))
      if (relTo) a.sub(frames.pose(relTo, t + H, pp).position)
      toFlightAt(t - H, b.copy(pCraft))
      if (relTo) b.sub(frames.pose(relTo, t - H, pp).position)
      return out.subVectors(a, b).divideScalar(2 * H)
    },
  }
}
