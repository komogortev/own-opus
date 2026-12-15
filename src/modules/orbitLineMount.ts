/**
 * Her orbit line at the helm (readouts R5, `docs/research/flight-readouts.md` §3 item 7, §4: "three.js line in the system
 * pass"; owner 2026-12-14: "start R5"): one lap of where she goes if he lets go of the keys now (`predictPath`), fading
 * ahead, round the body she is locked to. Tier 2: the AR switch (Z) hides it with the brackets.
 *
 * It hangs on the body's own group in the system scene (so the pass that draws the planet places it in the same frame),
 * turned back against the planet's spin: her flight is in the star frame's axes (`stationInSystem`), the planet's group
 * turns with its ground. Lengths in metres under a scale of the layer's units, so the vertices stay small (float32) and
 * the planet's far place rides the group's matrix (doubles on the CPU, camera-relative on the GPU).
 *
 * Held by the station's reach she would stay with it: the line starts from the station's velocity at her place. Held
 * by the ground (hovering) she has no orbit: no line. The autopilot is not modelled: the line is her coast.
 */
import { BufferAttribute, BufferGeometry, Group, Line, LineBasicMaterial, Vector3, type Object3D, type PerspectiveCamera } from 'three'
import { makePose } from '@/universe/frames'
import type { UniverseFrames } from '@/universe/station'
import { circularSpeed } from '@/vehicles/shipPhysics'
import { sceneToWorld } from './bracketTargets'
import type { StationLayer } from '@/station/StationLayer'
import type { BenchPilot } from '@/forge/pilot'
import { arView, type ArView } from '@/ui/arView'
import { paint } from '@/render/palette'
import { PATH_SAMPLES, predictPath, type Path, type PathStop, type PredictBody } from '@/vehicles/orbitPredict'
import { CARRIER_REACH_M, GROUND_REACH_M } from '@/forge/pilot'
import { AIM_EVERY_MS, STALE_MS } from './flightMarkersMount'
import { groundTrackPoints, trackGround } from './herGroundTrack'
import type { DescentView } from './descentView'

/** How often the path is predicted again, ms (as the aim distance, `AIM_EVERY_MS`). */
export const PATH_EVERY_MS = AIM_EVERY_MS

/** Opacity at her, and at the lap's end. */
export const PATH_ALPHA = { near: 0.9, far: 0.08 }

/** Her place relative to `bodyId` (world axes, m) if held at `scene` in the station at time `t`. */
export type Carry = (t: number, out: Vector3) => Vector3

/** The station carrying a point of its scene (`craft.position`), relative to the body she is locked to. */
export function stationCarry(frames: UniverseFrames, stationId: string, bodyId: string, scene: Vector3): Carry {
  // (her craft position is the station scene's: its origin is the station's centre, the reach's)
  const s = makePose()
  const b = makePose()
  const at = scene.clone()
  return (t, out) => sceneToWorld(at, frames.pose(stationId, t, s), out).sub(frames.pose(bodyId, t, b).position)
}

/**
 * Her path from the pilot's state now; null when she has none (no body, or the ground holds her). Held by the station's
 * reach she stays with it (the hold steers her to its point's velocity every step): the line is where the station
 * carries her place over a lap (`carry`, from the frame tree), through her. A coast from the station's velocity instead
 * left her 5.3 km off on pseudo-real after a quarter lap: the station's point moves 0.6 m/s off the circular speed the
 * assist would pull her to (R5 exit).
 */
export function herPath(p: BenchPilot, carry?: { at: (bodyId: string, scene?: Vector3) => Carry; t: number }): { body: string; path: Path } | null {
  const sh = p.ship
  const f = sh.frame
  if (!f || f.mu <= 0 || p.steeredBy === 'ground') return null
  const body = { mu: f.mu, radius: f.radius, surfaceRadius: f.surfaceRadius, soiRadius: f.soiRadius }
  if (p.steeredBy === 'station' && carry) return { body: f.id, path: carriedPath(sh.rel, carry.at(f.id), carry.t, body) }
  const vel = p.steeredBy === 'station' && sh.reference ? sh.reference : sh.vel
  const path = predictPath({ rel: sh.rel, vel, orbitRadius: p.steeredBy === 'none' ? sh.orbitRadius : NaN, settled: p.steeredBy === 'none' && sh.settled, accel: sh.accel }, body, catches(p, carry))
  return { body: f.id, path }
}

/**
 * Where a hold would catch her coasting (as `BenchPilot.carrierKind` decides): within the station's reach of its centre
 * (`CARRIER_REACH_M`), else within the ground's reach of the ground under her (`GROUND_REACH_M`). The line ends there:
 * past it she is not coasting (R5 exit: on toy the station's reach caught her again within half a lap).
 */
function catches(p: BenchPilot, carry?: { at: (bodyId: string, scene?: Vector3) => Carry; t: number }): PathStop | undefined {
  const f = p.ship.frame!
  const centre = p.steeredBy === 'none' && carry ? carry.at(f.id, ORIGIN) : null
  const g = p.ship.ground
  const c = new Vector3()
  return (rel, ahead) => {
    if (centre && centre(carry!.t + ahead, c).distanceTo(rel) <= CARRIER_REACH_M) return 'station'
    if (g?.velocity && rel.length() - g.radiusUnder(rel) <= GROUND_REACH_M) return 'ground'
    return null
  }
}

const ORIGIN = new Vector3()

/** One lap of the carried place, shifted to start at `rel` (her place now). */
export function carriedPath(rel: Vector3, carry: Carry, t: number, b: PredictBody): Path {
  const r0 = rel.length()
  const lapS = (2 * Math.PI * r0) / Math.max(1e-6, circularSpeed(b.mu, r0))
  const shift = new Vector3().subVectors(rel, carry(t, new Vector3()))
  const points = [rel.clone()]
  for (let i = 1; i <= PATH_SAMPLES; i++) points.push(carry(t + (lapS * i) / PATH_SAMPLES, new Vector3()).add(shift))
  return { points, end: 'lap', lapS }
}

export interface OrbitLine {
  readonly holder: Group
  readonly line: Line
  /** Draws `path` round `body` (the body's group in the system scene), or hides it (null). */
  show(at: { body: Object3D; path: Path; unitsPerMetre: number } | null): void
  /** Moves the line's start to her place now (m, relative to the body), between predictions. */
  head(rel: Vector3): void
  dispose(): void
}

/** The line object: PATH_SAMPLES + 1 points, an alpha per vertex. */
export function makeOrbitLine(): OrbitLine {
  const n = PATH_SAMPLES + 2
  const geo = new BufferGeometry()
  const pos = new BufferAttribute(new Float32Array(n * 3), 3)
  const col = new BufferAttribute(new Float32Array(n * 4), 4)
  geo.setAttribute('position', pos)
  geo.setAttribute('color', col)
  const line = new Line(geo, new LineBasicMaterial({ color: paint('hud.path'), vertexColors: true, transparent: true, depthWrite: false }))
  line.name = 'her-orbit-line'
  line.frustumCulled = false
  line.renderOrder = 2
  const holder = new Group()
  holder.name = 'her-orbit'
  holder.add(line)
  holder.visible = false
  return {
    holder,
    line,
    show(at) {
      if (!at) return void (holder.visible = false)
      if (holder.parent !== at.body) at.body.add(holder)
      // the body's turn undone: her path in the star frame's axes
      holder.quaternion.copy(at.body.quaternion).invert()
      holder.scale.setScalar(at.unitsPerMetre)
      const pts = at.path.points
      const m = Math.min(pts.length, n)
      for (let i = 0; i < m; i++) {
        pos.setXYZ(i, pts[i]!.x, pts[i]!.y, pts[i]!.z)
        col.setXYZW(i, 1, 1, 1, PATH_ALPHA.near + ((PATH_ALPHA.far - PATH_ALPHA.near) * i) / Math.max(1, m - 1))
      }
      pos.needsUpdate = col.needsUpdate = true
      geo.setDrawRange(0, m)
      holder.visible = true
    },
    head(rel) {
      pos.setXYZ(0, rel.x, rel.y, rel.z)
      pos.needsUpdate = true
    },
    dispose() {
      holder.removeFromParent()
      geo.dispose()
      ;(line.material as LineBasicMaterial).dispose()
    },
  }
}

/** Her ground track's line (`herGroundTrack.ts`): on the body's group untouched, so it turns with the ground. */
export function makeTrackLine(): { line: Line; show(at: { body: Object3D; n: number; unitsPerMetre: number } | null): void; readonly points: Float32Array; dispose(): void } {
  const n = PATH_SAMPLES + 2
  const geo = new BufferGeometry()
  const pos = new BufferAttribute(new Float32Array(n * 3), 3)
  geo.setAttribute('position', pos)
  const line = new Line(geo, new LineBasicMaterial({ color: paint('hud.groundTrack'), transparent: true, opacity: 0.85, depthWrite: false }))
  line.name = 'her-ground-track'
  line.frustumCulled = false
  line.renderOrder = 2
  line.visible = false
  return {
    line,
    points: pos.array as Float32Array,
    show(at) {
      if (!at) return void (line.visible = false)
      if (line.parent !== at.body) at.body.add(line)
      line.scale.setScalar(at.unitsPerMetre)
      pos.needsUpdate = true
      geo.setDrawRange(0, at.n)
      line.visible = at.n > 1
    },
    dispose() {
      line.removeFromParent()
      geo.dispose()
      ;(line.material as LineBasicMaterial).dispose()
    },
  }
}

export function mountHelmOrbitLine(layer: StationLayer, s: { pilot: () => BenchPilot | null | undefined; views?: () => { active: DescentView | undefined } | undefined }, view: ArView = arView, real: () => number = () => performance.now()): () => void {
  const ol = makeOrbitLine()
  const tl = makeTrackLine() // her ground track, from the same prediction
  const hide = () => (ol.show(null), tl.show(null))
  let drawnAt = -Infinity
  let her: ReturnType<typeof herPath> = null
  let herAt = -Infinity
  let herKey = ''
  const f = (_dt: number, _eye: PerspectiveCamera) => {
    const p = s.pilot()
    const sys = layer.system
    if (!p || !sys || !view.on) return void ((her = null), (herKey = ''), hide()) // AR off: nothing shown, nothing computed
    // the prediction (~2 ms before the assist settles) at most every PATH_EVERY_MS, or at once when her body or her hold
    // changes: its points ride the body, so between refreshes only its start would lag her: that one follows every frame
    const key = `${p.ship.frame?.id ?? ''}|${p.steeredBy}`
    const now = real()
    if (key !== herKey || now - herAt >= PATH_EVERY_MS) {
      const carry = { at: (id: string, at?: Vector3) => stationCarry(sys.frames, layer.spec.id, id, at ?? p.craft.position), t: layer.simTime }
      her = herPath(p, carry)
      herAt = now
      herKey = key
      const body = her ? sys.scene.children.find((c) => c.name === her!.body) : undefined
      ol.show(her && body ? { body, path: her.path, unitsPerMetre: sys.params.unitsPerMetre } : null)
      const spec = her && body ? sys.frames.bodies.find((b) => b.id === her!.body) : undefined
      const n = her && body && spec ? groundTrackPoints(her.path, layer.simTime, spec, trackGround(spec, s.views?.()?.active), tl.points) : 0
      tl.show(body && n > 1 ? { body, n, unitsPerMetre: sys.params.unitsPerMetre } : null)
    } else if (her) {
      if (!ol.holder.visible) ol.holder.visible = true // after the switch or the watchdog hid it
      if (tl.line.parent && !tl.line.visible && tl.line.geometry.drawRange.count > 1) tl.line.visible = true
      // the start on her every frame: held for PATH_EVERY_MS it lagged her by up to 11 px at speed, read as a flicker
      // (owner's screenshots; measured, R6 g). Every path starts at her place (`herPath`), so the rest stands.
      ol.head(p.ship.rel)
    }
    if (ol.holder.visible) drawnAt = now
  }
  const offAr = view.follow((on) => void (on || hide())) // the switch hides it at once, not at the next frame
  // the orbit view draws the system scene without the helm's frame: a line left from the helm would stand there
  const watch = setInterval(() => void (ol.holder.visible && real() - drawnAt > STALE_MS && hide()), STALE_MS / 2)
  layer.beforeOutside.add(f)
  return () => {
    clearInterval(watch)
    offAr()
    layer.beforeOutside.delete(f)
    ol.dispose()
    tl.dispose()
  }
}
