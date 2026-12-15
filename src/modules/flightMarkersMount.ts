/**
 * Readouts R3 at the Tern's helm in the station scene: the prograde / retrograde markers from her velocity relative to
 * what she steers by (`BenchPilot.motionInCraft`, the gauge's and the motion cue's frame), projected on the helm's
 * camera each frame; the distance under the aim point (`aimDistance.ts`) at 10 Hz. Off the helm (on foot, ashore)
 * nothing shows; the AR switch hides it all (`ui/flightMarkers.ts`). Paused (pause world) both readings stand: her
 * direction of motion and the figure are held, the aim's 10 Hz clock is the world's (it stands), and the held direction
 * is still projected each frame, so if he looks round during the pause the markers stay on her motion.
 */
import { PerspectiveCamera, Raycaster, Vector2, Vector3, type Object3D } from 'three'
import type { BenchPilot } from '@/forge/pilot'
import type { StationLayer } from '@/station/StationLayer'
import { mountFlightMarkers, type MarkersReading, type ScreenPoint } from '@/ui/flightMarkers'
import { formatDistance, groundHit, meshHit } from './aimDistance'
import { aimReal, realLabelsCached } from './realDistance'
import type { DescentView } from './descentView'
import { CUE } from './motionCue'
import { worldPause } from '@/universe/pause'
import { arView } from '@/ui/arView'

/** Aim refresh, ms. */
export const AIM_EVERY_MS = 100
/** Unseen this long (real ms) the markers hide: the orbit view does not draw the station scene (review of R3). */
export const STALE_MS = 250

const _v = new Vector3()
const _w = new Vector3()
const _r = new Vector3()
const _f = new Vector3()
const _o = new Vector3()
const _d = new Vector3()
const _c = new Vector2()
const ray = new Raycaster()
const bodyEye = new PerspectiveCamera()

/** A scene-metres direction from the eye onto the screen, CSS px; null behind the eye. */
export function projectDirection(eye: PerspectiveCamera, dir: Vector3, w: number, h: number): ScreenPoint | null {
  eye.getWorldDirection(_f)
  if (dir.dot(_f) <= 1e-6) return null
  const p = _w.copy(eye.position).addScaledVector(dir, 1000).project(eye)
  return { x: ((p.x + 1) / 2) * w, y: ((1 - p.y) / 2) * h }
}

/** Her direction of motion (unit, the scene's axes), or null: none under the motion cue's stop share. */
export function motionDirection(p: BenchPilot, out: Vector3): Vector3 | null {
  const v = p.motionInCraft(out)
  if (!v || !(p.gaugeFill() >= CUE.stop) || v.lengthSq() === 0) return null
  return v.normalize()
}

/** Prograde along `dir` and retrograde opposite, on screen. */
export function directionPoints(dir: Vector3 | null, eye: PerspectiveCamera, w: number, h: number): Pick<MarkersReading, 'pro' | 'retro'> {
  if (!dir) return { pro: null, retro: null }
  return { pro: projectDirection(eye, dir, w, h), retro: projectDirection(eye, _r.copy(dir).negate(), w, h) }
}

/** Her prograde and retrograde on screen: none under the motion cue's stop share (no motion to point along). */
export function markerPoints(p: BenchPilot, eye: PerspectiveCamera, w: number, h: number): Pick<MarkersReading, 'pro' | 'retro'> {
  return directionPoints(motionDirection(p, _v), eye, w, h)
}

/** The aim ray (through the screen centre, as drawn: the focus's view offset included), into `origin` / `dir`. */
export function aimRay(eye: PerspectiveCamera, origin: Vector3, dir: Vector3): void {
  ray.setFromCamera(_c.set(0, 0), eye)
  origin.copy(ray.ray.origin)
  dir.copy(ray.ray.direction)
}

/** What lies under the aim, m, and whether it is her planet's ground (else the station's meshes, her hull skipped):
 * whichever is nearer. Infinity, not ground, when nothing is. */
export function aimHit(eye: PerspectiveCamera, scene: readonly Object3D[], skip: readonly (Object3D | undefined)[], view: DescentView | undefined): { d: number; ground: boolean } {
  aimRay(eye, _o, _d)
  const mesh = meshHit(_o, _d, scene, skip)
  if (!view) return { d: mesh, ground: false }
  view.placeEye(eye, bodyEye)
  const dirBody = _w.copy(_d).applyQuaternion(eye.quaternion.clone().invert()).applyQuaternion(bodyEye.quaternion)
  const desc = view.surface.desc
  const ground = groundHit(bodyEye.position, dirBody, { surfaceRadiusAt: (d) => desc.surfaceRadiusAt(d), maxRadius: desc.radius + desc.maxHeight })
  return ground < mesh ? { d: ground, ground: true } : { d: mesh, ground: false }
}

/** What lies under the aim, m: the station's meshes (her hull skipped) or her planet's ground, whichever is nearer. */
export function aimDistance(eye: PerspectiveCamera, scene: readonly Object3D[], skip: readonly (Object3D | undefined)[], view: DescentView | undefined): number {
  return aimHit(eye, scene, skip, view).d
}

export interface HelmSources {
  pilot: () => BenchPilot | undefined
  views: () => { active: DescentView | undefined } | undefined
}

/** What pauses the readings: the world's pause (`universe/pause.ts`). */
export type PauseClock = { readonly paused: boolean; now(): number }

/** Mount the markers and the aim figure over the station scene; returns the dispose. */
export function mountHelmMarkers(container: HTMLElement, layer: StationLayer, s: HelmSources, pause: PauseClock = worldPause, real: () => number = () => performance.now()): () => void {
  const ui = mountFlightMarkers(container)
  let aimAt = -Infinity
  let aim: string | null = null
  const labels = realLabelsCached() // on toy, the aim reads as real (per target)
  const held = new Vector3()
  let hasDir = false
  let drawnAt = -Infinity
  let shown = false
  const clear = () => {
    aim = null
    aimAt = -Infinity
    hasDir = false
    shown = false
    ui.update(null)
  }
  const f = (_dt: number, eye: PerspectiveCamera) => {
    const p = s.pilot()
    if (!p) return void (shown && clear())
    drawnAt = real()
    shown = true
    eye.updateMatrixWorld()
    const w = container.clientWidth
    const h = container.clientHeight
    const t = pause.now() // stands while paused: the figure is held
    if (arView.on && (t - aimAt >= AIM_EVERY_MS || aim === null)) {
      aimAt = t
      const tern = layer.outside.tern.loaded?.group
      // her hull and the lines (the motion cue) left out before the test, not after: the raycast's cost
      const roots = layer.outside.scene.children.filter((c) => c !== tern && !(c as { isLine?: boolean }).isLine)
      aim = formatDistance(aimReal(aimHit(eye, roots, [tern], s.views()?.active), labels(layer), p.ship?.frame?.id ?? null, p.ship?.altitude ?? 0)) // on toy, her ground as real (a bench pilot may have no ship)
    }
    if (!pause.paused) hasDir = motionDirection(p, held) !== null
    ui.update({ ...directionPoints(hasDir ? held : null, eye, w, h), aim })
  }
  // the orbit view does not draw the station scene, so `f` stops: what it last showed would stand over that view
  const watch = setInterval(() => void (shown && real() - drawnAt > STALE_MS && clear()), STALE_MS / 2)
  layer.beforeOutside.add(f)
  return () => {
    clearInterval(watch)
    layer.beforeOutside.delete(f)
    ui.dispose()
  }
}
