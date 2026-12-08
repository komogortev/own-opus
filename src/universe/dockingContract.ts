/**
 * The docking contract, owned by the station (owner 2026-12-07: "The docking procedure contract established by station.
 * The act design, the model will have to respect contract with animations rotating to certain angle. Identifying the
 * touch with corresponding station marker."). Plain data + maths, three-free: any vessel model meets it.
 *
 * The station publishes, per dock: the approach axis (and its cone), the collar MARKER (pose + kind), the roll angle the
 * vessel's own dock marker must match, and the capture tolerances. The vessel declares a `VesselDockProfile`: how it
 * transfers people and, when it seals, its own dock marker in vessel-local metres. The contract judges the marker's
 * WORLD pose, so a vessel may meet the angle by rolling its hull or by an animation that turns a collar part: both count.
 *
 * Owner calls (2026-12-07):
 *  - Port: "Any free port": whichever free collar the vessel touches accepts it; an occupied collar or a marker of
 *    another kind never captures.
 *  - Tolerances: "Game (Recommended)": lateral ≤ 0.5 m, axis ≤ 5°, roll ≤ 5°, closing 0.05–0.5 m/s, sideways ≤ 0.2 m/s,
 *    hard lock 3 s after capture.
 *  - Roll: "the ship is not necessary connected sealed. it is his responsibility to match the dock params. should be in
 *    contract that not all models chose to respect due custom options of transfer". So the contract STATES each port's
 *    angle (0°: the vessel's up = the station's +Y, its floor level with the arm's floor); matching it is the vessel's
 *    job; and a vessel may declare `transfer: 'custom'` (its own ramp, tether, shuttle or EVA): it never seals, never
 *    captures, and is `berthed` when it holds station in the port's berth box instead.
 *
 * Sequence (sealed): free → approach (in the cone) → align (within `alignRangeM` of the collar) → touch (marker within
 * `contactM`) → capture (every tolerance held at the touch) → locked (still in contact `lockAfterS` later) → open (the
 * vessel's door opened to the collar's bore, owner 2026-12-07: "iris doors open up in docking procedure to match the
 * required radius"). A vessel whose door cannot open that wide is refused at the touch (`aperture`).
 * A touch that breaks any tolerance is `rejected` and stays so until the vessel backs off past `contactM + backoffM`.
 */
import { DOCKS, RING } from './stationShape'
import { insideCone, type ApproachCone, type V3 } from './stationFit'

/** A marker kind: the mating standard. A sealed touch captures only marker to marker of the same kind. */
export type MarkerKind = string
/** Station-a's collars' standard. */
export const COLLAR_A: MarkerKind = 'collar-a'

/** A marker's pose: its centre, its outward mating axis (unit) and its up (unit, ⊥ axis): the roll reference. */
export interface MarkerPose {
  position: V3
  axis: V3
  up: V3
}

export interface CaptureTolerance {
  /** Marker centre off the port's axis, m. */
  lateralM: number
  /** Marker axis off the port axis (anti-parallel), deg. */
  axisDeg: number
  /** Marker up off the port's required up, about the axis, deg. */
  rollDeg: number
  /** Closing speed along the axis at touch, m/s: [min, max] (min: a touch too soft does not latch). */
  closing: readonly [number, number]
  /** Sideways speed at touch, m/s. */
  sidewaysMps: number
}

/** The berth box a `custom`-transfer vessel holds in: on the axis, `gapM` out from the collar, slow, for `holdS`. */
export interface Berth {
  gapM: readonly [number, number]
  radiusM: number
  maxSpeedMps: number
  holdS: number
}

export interface DockPort {
  /** `dock-1` … `dock-4`, the exterior's `ext-dock#n`. */
  id: string
  /** Station-local metres (the exterior's frame): the collar face's centre, its outward axis, the station's up. */
  marker: MarkerPose & { kind: MarkerKind }
  /** The roll the vessel's marker up must make with `marker.up`, about the axis, deg (owner: the vessel's job to match). */
  rollDeg: number
  /**
   * The collar's clear bore radius, m: the passage the vessel's door must open to once locked (owner 2026-12-07: "iris
   * doors open up in docking procedure to match the required radius").
   */
  apertureM: number
  approach: ApproachCone
}

export interface DockingContract {
  stationId: string
  ports: readonly DockPort[]
  tolerance: CaptureTolerance
  /** Contact: the vessel marker's gap to the collar face, m. */
  contactM: number
  /** Inside this range of the collar the vessel is aligning (the proposed proximity cap's 5 m/s zone starts here). */
  alignRangeM: number
  /** A rejected vessel must back off this far past contact before it may touch again, m. */
  backoffM: number
  lockAfterS: number
  berth: Berth
}

/** How a vessel transfers people: through a sealed collar, or by its own means (owner: "custom options of transfer"). */
export type Transfer = 'sealed' | 'custom'

export interface VesselDockProfile {
  vesselId: string
  transfer: Transfer
  /**
   * Its own dock marker, vessel-local metres (on a part an animation may turn), and the widest its door opens (radius,
   * m: an iris fully open). Required when `transfer` is 'sealed'.
   */
  marker?: MarkerPose & { kind: MarkerKind; apertureM: number }
}

/** The collar's face reaches this far out from the ring module's outer face, m: the arm (−14 → −32) + collar (2.6). */
export const COLLAR_REACH_M = 34.6
/** The collar's bore: its lathe profile's inner radius (0.3 of the 8 m collar, `stationExterior.ts` `COLLAR`), m. */
export const COLLAR_BORE_M = 2.4
/** The ring module's radial depth, m (`RING.module[2]`): docks sit on its outer face. */
const MODULE_DEPTH = RING.module[2]
/** The arm runs at the spoke's centre height (Q115). */
const COLLAR_Y = RING.y

/** The approach cone (Q117): 30° half angle, 20 m at the collar, out to 3 km. */
export const APPROACH = { halfAngle: Math.PI / 6, r0: 20, length: 3000 } as const

const DEG = Math.PI / 180

/** Station-a's contract, built from the shape (`stationShape.ts`); the exterior's anchors are held to it by a test. */
export function stationDockingContract(stationId = 'station-a'): DockingContract {
  const reach = RING.r + MODULE_DEPTH / 2 + COLLAR_REACH_M
  const ports = DOCKS.map((theta, k): DockPort => {
    const axis: V3 = [Math.sin(theta), 0, Math.cos(theta)]
    const position: V3 = [reach * axis[0], COLLAR_Y, reach * axis[2]]
    return {
      id: `dock-${k + 1}`,
      marker: { kind: COLLAR_A, position, axis, up: [0, 1, 0] },
      rollDeg: 0,
      apertureM: COLLAR_BORE_M,
      approach: { apex: position, axis, ...APPROACH },
    }
  })
  return {
    stationId,
    ports,
    tolerance: { lateralM: 0.5, axisDeg: 5, rollDeg: 5, closing: [0.05, 0.5], sidewaysMps: 0.2 },
    contactM: 0.3,
    alignRangeM: 50,
    backoffM: 1,
    lockAfterS: 3,
    berth: { gapM: [5, 50], radiusM: 5, maxSpeedMps: 0.2, holdS: 3 },
  }
}

// ── vector helpers (tuples, no allocation-free claims: this runs once a step per docking vessel) ──
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const len = (a: V3): number => Math.sqrt(dot(a, a))
const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const angle = (a: V3, b: V3): number => Math.acos(Math.max(-1, Math.min(1, dot(a, b) / (len(a) * len(b)))))

/** Rotates v about unit axis k by `rad` (Rodrigues). */
function rotateAbout(v: V3, k: V3, rad: number): V3 {
  const c = Math.cos(rad)
  const s = Math.sin(rad)
  const kxv = cross(k, v)
  const kv = dot(k, v) * (1 - c)
  return [v[0] * c + kxv[0] * s + k[0] * kv, v[1] * c + kxv[1] * s + k[1] * kv, v[2] * c + kxv[2] * s + k[2] * kv]
}

/** Rotates v by the unit quaternion q = [x, y, z, w]. */
export function rotateByQuat(v: V3, q: readonly [number, number, number, number]): V3 {
  const [x, y, z, w] = q
  const u: V3 = [x, y, z]
  const t = scale(cross(u, v), 2)
  const ut = cross(u, t)
  return [v[0] + w * t[0] + ut[0], v[1] + w * t[1] + ut[1], v[2] + w * t[2] + ut[2]]
}

/**
 * A vessel's local dock marker in the station frame, given the vessel's pose there (position, quaternion [x,y,z,w]).
 * A marker on an animated part: pass the part's pose instead (the marker is local to whatever carries it).
 */
export function markerToStation(local: MarkerPose, pose: { position: V3; quaternion: readonly [number, number, number, number] }): MarkerPose {
  const p = rotateByQuat(local.position, pose.quaternion)
  return {
    position: [p[0] + pose.position[0], p[1] + pose.position[1], p[2] + pose.position[2]],
    axis: rotateByQuat(local.axis, pose.quaternion),
    up: rotateByQuat(local.up, pose.quaternion),
  }
}

/** Why a touch did not capture. */
export type TouchFault = 'transfer-custom' | 'wrong-kind' | 'aperture' | 'occupied' | 'lateral' | 'axis' | 'roll' | 'closing-fast' | 'closing-slow' | 'sideways'

/** How the vessel's marker sits against a port: the numbers every tolerance reads. */
export interface PortReading {
  /** Along the port's axis from the collar face (+ = outside), m. */
  gapM: number
  lateralM: number
  axisDeg: number
  rollDeg: number
  /** Toward the collar along the axis (+ = closing), m/s. */
  closingMps: number
  sidewaysMps: number
}

/** Reads a vessel marker (station frame) and its velocity relative to the station against `port`. */
export function readPort(port: DockPort, m: MarkerPose, relVel: V3): PortReading {
  const a = port.marker.axis
  const d = sub(m.position, port.marker.position)
  const gap = dot(d, a)
  const lateral = len(sub(d, scale(a, gap)))
  const axisDeg = angle(m.axis, scale(a, -1)) / DEG
  // roll: the marker's up and the port's required up, both projected onto the plane ⊥ the port's axis
  const want = rotateAbout(port.marker.up, a, port.rollDeg * DEG)
  const upP = sub(m.up, scale(a, dot(m.up, a)))
  const rollDeg = len(upP) < 1e-9 ? 180 : angle(upP, want) / DEG
  const closing = -dot(relVel, a)
  const sideways = len(sub(relVel, scale(a, -closing)))
  return { gapM: gap, lateralM: lateral, axisDeg, rollDeg, closingMps: closing, sidewaysMps: sideways }
}

/**
 * Judges a touch: [] = captures. `occupied` = another vessel holds this port. A custom-transfer vessel never captures
 * (it does not seal: owner, "not all models chose to respect"); a marker of another kind never latches.
 */
export function judgeTouch(c: DockingContract, port: DockPort, profile: VesselDockProfile, r: PortReading, occupied = false): TouchFault[] {
  if (profile.transfer === 'custom' || !profile.marker) return ['transfer-custom']
  const t = c.tolerance
  const out: TouchFault[] = []
  if (profile.marker.kind !== port.marker.kind) out.push('wrong-kind')
  if (profile.marker.apertureM < port.apertureM) out.push('aperture') // its door could never open the passage
  if (occupied) out.push('occupied')
  if (r.lateralM > t.lateralM) out.push('lateral')
  if (r.axisDeg > t.axisDeg) out.push('axis')
  if (r.rollDeg > t.rollDeg) out.push('roll')
  if (r.closingMps > t.closing[1]) out.push('closing-fast')
  if (r.closingMps < t.closing[0]) out.push('closing-slow')
  if (r.sidewaysMps > t.sidewaysMps) out.push('sideways')
  return out
}

/** The port whose cone holds `p` (station frame), nearest collar first; undefined outside every cone. */
export function portFor(c: DockingContract, p: V3): DockPort | undefined {
  let best: DockPort | undefined
  let bestD = Infinity
  for (const port of c.ports) {
    if (!insideCone(port.approach, p)) continue
    const d = len(sub(p, port.marker.position))
    if (d < bestD) {
      bestD = d
      best = port
    }
  }
  return best
}

export type DockPhase = 'free' | 'approach' | 'align' | 'touch' | 'capture' | 'locked' | 'open' | 'rejected' | 'berthed'

/** One step's observation of the vessel: its marker (sealed) or reference point (custom) in the station frame, its velocity relative to the station. */
export interface DockObservation {
  /** The vessel's marker pose in the station frame (a custom vessel passes the point it holds at the berth). */
  marker: MarkerPose
  relVel: V3
  /** How far the vessel's door is open now (radius, m); 0 or unset = shut. Read once locked. */
  apertureM?: number
}

/**
 * The station's side of one vessel's docking: steps the sequence from observations. The vessel (its pilot, autopilot
 * or animation) does the flying and the turning; this only judges, so any model that meets the contract docks.
 */
export class DockingSequence {
  phase: DockPhase = 'free'
  port: DockPort | undefined
  /** The faults of the last rejected touch. */
  faults: TouchFault[] = []
  /** Seconds in contact since capture, or in the berth box (custom). */
  private held = 0

  constructor(
    readonly contract: DockingContract,
    readonly profile: VesselDockProfile,
    /** Ports another vessel holds (the station's register): "any free port". */
    private readonly isOccupied: (portId: string) => boolean = () => false,
  ) {}

  step(dt: number, o: DockObservation): DockPhase {
    const c = this.contract
    // Locked, the vessel opens its door (an iris, owner) to the collar's bore: the passage is open once it reaches it.
    // Undocking is its own act (not in this slice).
    if (this.phase === 'locked' || this.phase === 'open') {
      this.phase = (o.apertureM ?? 0) >= this.port!.apertureM ? 'open' : 'locked'
      return this.phase
    }
    if (this.phase === 'capture') {
      const r = readPort(this.port!, o.marker, o.relVel)
      if (r.gapM > c.contactM) return this.reset()
      this.held += dt
      if (this.held >= c.lockAfterS) this.phase = 'locked'
      return this.phase
    }
    // a captured or berthing vessel keeps its port; otherwise the cone it is in picks one (any free port)
    this.port = this.phase === 'berthed' || this.phase === 'rejected' ? this.port : portFor(c, o.marker.position)
    if (!this.port) return this.reset()
    const r = readPort(this.port, o.marker, o.relVel)
    if (this.phase === 'rejected') {
      if (r.gapM > c.contactM + c.backoffM) this.phase = 'align'
      return this.phase
    }
    if (this.profile.transfer === 'custom') return this.berth(dt, r)
    if (r.gapM <= c.contactM) {
      this.faults = judgeTouch(c, this.port, this.profile, r, this.isOccupied(this.port.id))
      this.phase = this.faults.length === 0 ? 'capture' : 'rejected'
      this.held = 0
      return this.phase
    }
    this.phase = r.gapM <= c.alignRangeM ? 'align' : 'approach'
    return this.phase
  }

  private berth(dt: number, r: PortReading): DockPhase {
    const b = this.contract.berth
    const speed = Math.hypot(r.closingMps, r.sidewaysMps)
    const inBox = r.gapM >= b.gapM[0] && r.gapM <= b.gapM[1] && r.lateralM <= b.radiusM && speed <= b.maxSpeedMps
    if (!inBox) {
      this.held = 0
      this.phase = r.gapM <= this.contract.alignRangeM ? 'align' : 'approach'
      return this.phase
    }
    this.held += dt
    this.phase = this.held >= b.holdS ? 'berthed' : 'align'
    return this.phase
  }

  private reset(): DockPhase {
    this.phase = 'free'
    this.port = undefined
    this.held = 0
    return this.phase
  }
}
