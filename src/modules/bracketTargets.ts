/**
 * What the brackets can tag (readouts R4, `docs/research/flight-readouts.md` §3 items 6 and 8, F8 a; owner 2026-12-14:
 * "start R4"): the world's own kinds, placed in the station scene (the helm's eye) at the frame tree's time.
 *  - Planet, Moon: every body on the tree, its sphere (`radiusM`).
 *  - Station: the station's bounding sphere in its own frame.
 *  - Dock: its four ports' collar faces (`stationDockingContract`), tagged only while the station itself is too large
 *    on screen for a bracket of its own (A5: the station's bracket stands for its docks at range) [proposal].
 *  - Ship: none yet (the Tern is the only ship, and at the helm she is his own).
 * Velocities are world (star-centred, inertial) m/s, so a lock reads relative speed without the station frame's turn.
 */
import { Quaternion, Vector3 } from 'three'
import type { UniverseFrames } from '@/universe/station'
import { makePose } from '@/universe/frames'
import { stationDockingContract } from '@/universe/dockingContract'
import { bodyWord } from './gaugeReading'

export type TargetClass = 'Star' | 'Planet' | 'Moon' | 'Station' | 'Dock'

export interface Target {
  id: string
  cls: TargetClass
  /** "Planet a", "Moon", "Station", "Dock 3". */
  name: string
  /** Centre in the station scene, m. */
  scene: Vector3
  /** Centre in world metres, and its world velocity, m/s. */
  world: Vector3
  velocity: Vector3
  /** Radius, m (what the on-screen size and the surface distance read). */
  radius: number
  /** Tagged only while this one is too large on screen for its own bracket (the docks: the station's id). */
  under?: string
  /** Seen only from this side (unit, the scene's axes): a dock's collar faces out; from behind, the hull hides it. */
  facing?: Vector3
}

/**
 * Half the central-difference span for velocities, s: as `carrierFrame.ts`'s. A wider one misreads a fast tight orbit (toy:
 * the planet goes round the star at 6.8 km/s; ±0.5 s read her 4 m/s off).
 */
const H = 1e-3
const _p = makePose()
const _q = makePose()
const _m = makePose()
const _qi = new Quaternion()

/** World point → station scene, at the station pose `s`. */
function toScene(world: Vector3, s: { position: Vector3; quaternion: Quaternion }, out: Vector3): Vector3 {
  return out.copy(world).sub(s.position).applyQuaternion(_qi.copy(s.quaternion).invert())
}

/** Station scene point → world, at the station pose `s`. */
export function sceneToWorld(scene: Vector3, s: { position: Vector3; quaternion: Quaternion }, out: Vector3): Vector3 {
  return out.copy(scene).applyQuaternion(s.quaternion).add(s.position)
}

/** The world velocity of a point held fixed in the station scene at `scene`, m/s (central difference over ±H s). */
export function stationPointVelocity(frames: UniverseFrames, stationId: string, scene: Vector3, t: number, out: Vector3): Vector3 {
  frames.pose(stationId, t + H, _p)
  frames.pose(stationId, t - H, _q)
  const a = sceneToWorld(scene, _p, new Vector3())
  const b = sceneToWorld(scene, _q, new Vector3())
  return out.copy(a).sub(b).divideScalar(2 * H)
}

/** Every target at time `t`. `station`: the station's sphere in its scene. */
export function bracketTargets(frames: UniverseFrames, stationId: string, station: { center: Vector3; radius: number }, t: number, star?: { radiusM: number }): Target[] {
  frames.pose(stationId, t, _m)
  const out: Target[] = []
  // the Sun (owner: "Why is Sun not targetable?"): the frames are star-centred, so it is the origin, still
  if (star) {
    const world = new Vector3()
    out.push({ id: 'star', cls: 'Star', name: 'Sun', scene: toScene(world, _m, new Vector3()), world, velocity: new Vector3(), radius: star.radiusM })
  }
  const planetIds = new Set(frames.planets.map((p) => p.id))
  for (const b of frames.bodies) {
    frames.pose(b.id, t, _p)
    const world = _p.position.clone()
    frames.pose(b.id, t + H, _p)
    frames.pose(b.id, t - H, _q)
    const velocity = _p.position.clone().sub(_q.position).divideScalar(2 * H)
    out.push({ id: b.id, cls: planetIds.has(b.id) ? 'Planet' : 'Moon', name: bodyWord(b.id), scene: toScene(world, _m, new Vector3()), world, velocity, radius: b.radiusM })
  }
  const stationWorld = sceneToWorld(station.center, _m, new Vector3())
  const ports = stationDockingContract(stationId).ports
  // its size on screen is its body's, the dock ring's: its sphere takes in the solar arrays (2.3 km), so at 10 km it
  // counted as large while it looked small, and its docks' brackets lay on each other (on-screen pass, 2026-12-14)
  const ring = ports.reduce((r, p) => Math.max(r, new Vector3(...p.marker.position).distanceTo(station.center)), 0)
  out.push({ id: stationId, cls: 'Station', name: 'Station', scene: station.center.clone(), world: stationWorld, velocity: stationPointVelocity(frames, stationId, station.center, t, new Vector3()), radius: ring > 0 ? ring * STATION_BODY : station.radius })
  for (const port of ports) {
    const scene = new Vector3(...port.marker.position)
    out.push({ id: port.id, cls: 'Dock', name: `Dock ${port.id.replace(/\D/g, '')}`, scene, world: sceneToWorld(scene, _m, new Vector3()), velocity: stationPointVelocity(frames, stationId, scene, t, new Vector3()), radius: port.apertureM * 2, under: stationId, facing: new Vector3(...port.marker.axis).normalize() })
  }
  return out
}

/** The station's bracket radius: its dock ring's, with a margin for the hull past it. */
export const STATION_BODY = 1.1

/**
 * Bracket rules [proposal]: at most this many, none nearer than this (surface, m), none wider on screen than this (px);
 * no two nearer each other on screen than this (px, two brackets' width): the farther one is dropped (on-screen pass:
 * "Dock 3 · 4.49 km" lay on another label, unreadable).
 */
export const BRACKETS = { max: 6, minDistM: 150, maxPx: 40, overlapPx: 52 } as const

export interface Tagged {
  t: Target
  /** Screen centre, CSS px. */
  x: number
  y: number
  /** On-screen diameter, px. */
  px: number
  /** Eye to surface, m. */
  distance: number
}

/**
 * The brackets to draw from the eye at `eye` (scene metres) with projection `project` (scene point → CSS px, null
 * behind the eye or off screen) and `pxPerRad` (screen px per radian at the centre): under `BRACKETS.maxPx` on screen,
 * farther than `BRACKETS.minDistM`, not hidden behind a body's sphere, nearest first, at most `BRACKETS.max`. The locked
 * one (`lockId`) skips the size and distance rules (its readout stays) but not the screen or the occlusion.
 */
export function selectBrackets(
  targets: readonly Target[],
  eye: Vector3,
  project: (p: Vector3) => { x: number; y: number } | null,
  pxPerRad: number,
  lockId: string | null = null,
  /**
   * Where distances are measured from (her place, scene coords): the helm's eye is a chase camera ~320 m behind her,
   * and from it the dock she sits in read "319 m" and drew a bracket (on-screen pass, 2026-12-14). Size, occlusion and
   * the screen stay the eye's. Default: the eye.
   */
  from: Vector3 = eye,
): Tagged[] {
  const seen = new Map<string, Tagged & { big: boolean }>()
  const bodies = targets.filter((t) => t.cls === 'Star' || t.cls === 'Planet' || t.cls === 'Moon')
  for (const t of targets) {
    const c = t.scene.distanceTo(eye)
    if (c - t.radius <= 0) continue
    const distance = Math.max(0, t.scene.distanceTo(from) - t.radius)
    const px = 2 * Math.atan(t.radius / c) * pxPerRad
    const s = project(t.scene)
    const occluded = !s ? false : bodies.some((b) => b !== t && blocks(eye, t.scene, b.scene, b.radius)) || behind(eye, t)
    seen.set(t.id, { t, x: s?.x ?? NaN, y: s?.y ?? NaN, px, distance, big: px > BRACKETS.maxPx || !s || occluded })
  }
  const list: Tagged[] = []
  for (const g of seen.values()) {
    if (!Number.isFinite(g.x)) continue
    if (g.t.under && !(seen.get(g.t.under)?.big ?? true) && g.t.id !== lockId) continue // the parent's bracket stands for it
    if (g.t.id === lockId) {
      if (!behind(eye, g.t) && !targets.some((b) => (b.cls === 'Star' || b.cls === 'Planet' || b.cls === 'Moon') && b !== g.t && blocks(eye, g.t.scene, b.scene, b.radius))) list.push(g)
      continue
    }
    if (g.big || g.distance < BRACKETS.minDistM) continue
    list.push(g)
  }
  list.sort((a, b) => (a.t.id === lockId ? -1 : b.t.id === lockId ? 1 : a.distance - b.distance))
  const kept: Tagged[] = []
  // the lock and the nearer win; a place and its own parts never knock each other out (review of R6: the Station locked,
  // the dock she heads for lay at its centre on screen and lost its bracket; the station's box is wide, its label far)
  const kin = (a: Target, b: Target) => a.under === b.id || b.under === a.id
  for (const g of list) if (!kept.some((k) => !kin(k.t, g.t) && Math.hypot(k.x - g.x, k.y - g.y) < BRACKETS.overlapPx)) kept.push(g)
  return kept.slice(0, BRACKETS.max).map(({ t, x, y, px, distance }) => ({ t, x, y, px, distance }))
}

/** A one-sided target seen from behind (a dock on the station's far side). */
function behind(eye: Vector3, t: Target): boolean {
  return !!t.facing && new Vector3().subVectors(eye, t.scene).dot(t.facing) <= 0
}

/** Does the sphere (c, r) hide the point p from the eye? (It lies on the segment's near side, crossing it.) */
function blocks(eye: Vector3, p: Vector3, c: Vector3, r: number): boolean {
  const d = new Vector3().subVectors(p, eye)
  const len = d.length()
  d.divideScalar(len)
  const s = new Vector3().subVectors(c, eye).dot(d)
  if (s <= 0 || s >= len) return false
  const closest = eye.clone().addScaledVector(d, s)
  return closest.distanceTo(c) < r
}

/** A lock's readout: relative speed (m/s) and closing time (s; null while opening or still). */
export function lockReadout(rel: Vector3, relV: Vector3, radius: number): { speed: number; closing: number; time: number | null; distance: number } {
  const c = rel.length()
  const closing = c > 0 ? -rel.dot(relV) / c : 0
  const distance = Math.max(0, c - radius)
  return { speed: relV.length(), closing, time: closing > 1e-6 ? distance / closing : null, distance }
}
