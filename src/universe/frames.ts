/**
 * Reference frames as a tree (`docs/ENTITIES.md` §2): every entity stores its pose LOCAL to one
 * frame; its world pose is the parent chain composed. All lengths in METRES, times in seconds.
 *
 *   system (star at origin) └ planet-a (Kepler orbit round the star) └ station-a (Kepler orbit
 *   round planet-a) └ character (walks in station-local metres)
 *
 * A frame's local pose is a pure function of universe time `t`, like the planets' analytic orbits,
 * so the system frame always ticks and anything parented to it follows. Slice 4 places the station
 * into the live universe by parenting the SAME frame under the live system layer's planet: no change
 * to the interior, which only ever sees station-local metres.
 */
import { Matrix4, Quaternion, Vector3 } from 'three'
import { orbitPosition, type KeplerOrbit } from '@/layers/system/orbit'

export interface Pose {
  position: Vector3
  quaternion: Quaternion
}

export const makePose = (): Pose => ({ position: new Vector3(), quaternion: new Quaternion() })

export interface Frame {
  readonly id: string
  readonly parent: Frame | null
  /** Pose of this frame's origin and axes in its PARENT's frame at time `t`; written into `out`. */
  localPose(t: number, out: Pose): Pose
}

/** The root: the star-centred inertial frame. */
export class RootFrame implements Frame {
  readonly parent = null
  constructor(readonly id: string) {}
  localPose(_t: number, out: Pose): Pose {
    out.position.set(0, 0, 0)
    out.quaternion.identity()
    return out
  }
}

/**
 * Attitude of an orbiting frame:
 *  - `inertial`: axes stay parallel to the parent's (the station does not spin; the planet sweeps
 *    round its windows once per orbit);
 *  - `nadir`: local −X always points at the parent's origin, local +Y along the orbit normal
 *    (tidally locked; the planet stands still in one window);
 *  - `cap-nadir` (Q118, owner 2026-12-05 "All as Recommended"): local +Y (the station's glazed cap, its cupola) always
 *    points at the parent's origin and local +Z along the velocity, as the ISS Cupola faces Earth. The station turns
 *    once per orbit; from inside the planet stands overhead.
 *    Q120 (owner 2026-12-05: "rotate the station against its axis. About ¾"; 67.5° as Recommended): the frame's
 *    `capTiltDeg` turns the cap that far off nadir toward the velocity (about local x, the orbit normal's line), so the
 *    planet stands at elevation 90° − tilt over the +Z facet: in the side windows of every deck (`deckView.ts`). Q124
 *    turned it to 90° (the axis horizontal: the planet on the horizon), then 100° (bottom 10° toward the planet).
 */
export type Attitude = 'inertial' | 'nadir' | 'cap-nadir'

const scratch = { a: [0, 0, 0] as [number, number, number], b: [0, 0, 0] as [number, number, number] }

/**
 * A frame something carries (owner 2026-12-08: "Yes, frame tree"): no orbit, its pose in its parent is whatever the
 * thing moving it last wrote (`local`), e.g. the Tern under the station, flown in the station's metres.
 */
export class CarriedFrame implements Frame {
  readonly local: Pose = makePose()
  constructor(
    readonly id: string,
    readonly parent: Frame,
  ) {}

  localPose(_t: number, out: Pose): Pose {
    out.position.copy(this.local.position)
    out.quaternion.copy(this.local.quaternion)
    return out
  }
}

const Y_AXIS = new Vector3(0, 1, 0)

/**
 * A body's turning frame (PLAN shared-frame A0, `docs/plans/shared-frame.md`): the origin at its parent's, the axes
 * turned about the parent's +Y by `angle(t)`, as a planet's surface turns (`planetSpinAngle`). A body vector b is
 * `angle`-turned into the parent: Ry(angle)·b.
 */
export class SpinFrame implements Frame {
  constructor(
    readonly id: string,
    readonly parent: Frame,
    private readonly angle: (t: number) => number,
  ) {}

  localPose(t: number, out: Pose): Pose {
    out.position.set(0, 0, 0)
    out.quaternion.setFromAxisAngle(Y_AXIS, this.angle(t))
    return out
  }
}

export class OrbitFrame implements Frame {
  constructor(
    readonly id: string,
    readonly parent: Frame,
    /** Semi-major axis in METRES. */
    readonly orbit: KeplerOrbit,
    readonly attitude: Attitude = 'inertial',
    /** `cap-nadir` only: the cap's angle off nadir, degrees (Q120); 0 = the cap straight at the planet. */
    readonly capTiltDeg = 0,
  ) {}

  localPose(t: number, out: Pose): Pose {
    const p = orbitPosition(this.orbit, t, scratch.a)
    out.position.set(p[0], p[1], p[2])
    if (this.attitude === 'inertial') {
      out.quaternion.identity()
      return out
    }
    const q = orbitPosition(this.orbit, t + 1e-3, scratch.b)
    const r = new Vector3(p[0], p[1], p[2])
    const v = new Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2])
    if (this.attitude === 'cap-nadir') {
      // Untilted: +Y → parent origin (n), +Z → along the velocity made square to r (f), X = Y × Z (right-handed).
      // Tilted by θ about X: Y = n cos θ − f sin θ, Z = n sin θ + f cos θ, so the parent lies at (0, cos θ, sin θ).
      const n = r.clone().normalize().negate()
      const f = v.addScaledVector(n, -v.dot(n)).normalize()
      const th = (this.capTiltDeg * Math.PI) / 180
      const c = Math.cos(th)
      const s = Math.sin(th)
      const y = n.clone().multiplyScalar(c).addScaledVector(f, -s)
      const z = n.multiplyScalar(s).addScaledVector(f, c)
      const x = new Vector3().crossVectors(y, z)
      out.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(x, y, z))
      return out
    }
    // Nadir: −X → parent origin, +Y → orbit normal (r × v), Z completes a right-handed basis.
    const x = r.clone().normalize() // +X points away from the parent, so −X points at it
    const y = new Vector3().crossVectors(r, v).normalize()
    const z = new Vector3().crossVectors(x, y)
    out.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(x, y, z))
    return out
  }
}

/** Where the parent's centre lies in a `cap-nadir` frame tilted `capTiltDeg` (Q120): a fixed unit vector. */
export function capNadirParentLocal(capTiltDeg: number, out = new Vector3()): Vector3 {
  const th = (capTiltDeg * Math.PI) / 180
  return out.set(0, Math.cos(th), Math.sin(th))
}

/** Pose of `frame` in the root frame at time `t` (parent chain composed). */
export function worldPose(frame: Frame, t: number, out: Pose = makePose()): Pose {
  frame.localPose(t, out)
  const parentPose = makePose()
  for (let f = frame.parent; f; f = f.parent) {
    f.localPose(t, parentPose)
    // child-in-grandparent = parent ∘ child
    out.position.applyQuaternion(parentPose.quaternion).add(parentPose.position)
    out.quaternion.premultiply(parentPose.quaternion)
  }
  return out
}

/** Pose of `frame` in its ancestor `anc` (null: the root) at time `t`: the chain composed up to it, not past it. */
function poseInAncestor(frame: Frame, anc: Frame | null, t: number, out: Pose, parentPose: Pose): Pose {
  out.position.set(0, 0, 0)
  out.quaternion.identity()
  for (let f: Frame | null = frame; f && f !== anc; f = f.parent) {
    f.localPose(t, parentPose)
    out.position.applyQuaternion(parentPose.quaternion).add(parentPose.position)
    out.quaternion.premultiply(parentPose.quaternion)
  }
  return out
}

const poseInScratch = { ref: makePose(), step: makePose(), q: new Quaternion() }

/**
 * Pose of `frame` in `ref` at time `t` (PLAN shared-frame A0: the one answer every conversion between two frames is
 * held to). Both are composed only up to their nearest common ancestor, so two frames near each other (the Tern and a
 * planet's surface) never pass through star-centred metres, where a double's spacing is ~3e-5 m at 1 AU. `out` must not
 * be a frame's own `local` (it is zeroed before the chain is read; review of A0).
 */
export function poseIn(frame: Frame, ref: Frame, t: number, out: Pose = makePose()): Pose {
  const above = new Set<Frame>()
  for (let f: Frame | null = ref; f; f = f.parent) above.add(f)
  let common: Frame | null = frame
  while (common && !above.has(common)) common = common.parent
  const s = poseInScratch
  poseInAncestor(frame, common, t, out, s.step)
  poseInAncestor(ref, common, t, s.ref, s.step)
  s.q.copy(s.ref.quaternion).invert()
  out.position.sub(s.ref.position).applyQuaternion(s.q)
  out.quaternion.premultiply(s.q)
  return out
}

/** A point given in `frame`'s local metres, expressed in the root frame at time `t`. */
export function toWorld(frame: Frame, t: number, local: Vector3, out = new Vector3()): Vector3 {
  const p = worldPose(frame, t)
  return out.copy(local).applyQuaternion(p.quaternion).add(p.position)
}

/** Circular-orbit period round a body of surface gravity g and radius R at orbit radius r: 2π√(r³/μ), μ = g·R². */
export function circularPeriod(surfaceGravity: number, radiusM: number, orbitRadiusM: number): number {
  const mu = surfaceGravity * radiusM * radiusM
  return 2 * Math.PI * Math.sqrt((orbitRadiusM * orbitRadiusM * orbitRadiusM) / mu)
}
