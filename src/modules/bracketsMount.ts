/**
 * Readouts R4 at the Tern's helm in the station scene: the brackets (`bracketTargets.ts`, `ui/brackets.ts`), projected
 * on the helm's camera each frame, and the lock (a click on a bracket: under the crosshair with the mouse captured,
 * under the cursor where the browser refuses the capture; the same click again lets go) [proposal, after Outer Wilds:
 * "lock on a body (left mouse)"]. The click is only read: steering still gets it. Off the helm, without the system
 * (the yard) or when the station scene stops drawing (the orbit view), nothing shows; the AR switch hides it all.
 */
import { Vector3, type PerspectiveCamera } from 'three'
import type { BenchPilot } from '@/forge/pilot'
import type { StationLayer } from '@/station/StationLayer'
import { makePose } from '@/universe/frames'
import { BRACKETS, bracketTargets, lockReadout, sceneToWorld, selectBrackets, stationPointVelocity, type Tagged, type Target } from './bracketTargets'
import { formatDistance } from './aimDistance'
import { realLabelsCached, type RealScale } from './realDistance'
import { STALE_MS } from './flightMarkersMount'
import { lockLine, mountBrackets, type BracketView } from '@/ui/brackets'
import { arView } from '@/ui/arView'

const _n = new Vector3()
const _s = makePose()
const _c = new Vector3()
const _fw = new Vector3()

/**
 * A scene point on screen, CSS px; null behind the eye or off the screen. No near / far test: the helm's camera reaches
 * 400 m (the interior's far plane), and the brackets are for what lies beyond it (review of R4).
 */
export function projectPoint(eye: PerspectiveCamera, q: Vector3, w: number, h: number): { x: number; y: number } | null {
  if (_fw.subVectors(q, eye.position).dot(eye.getWorldDirection(_c)) <= 0) return null
  const n = _n.copy(q).project(eye)
  if (Math.abs(n.x) > 1 || Math.abs(n.y) > 1) return null
  return { x: ((n.x + 1) / 2) * w, y: ((1 - n.y) / 2) * h }
}

/**
 * A point's place on the screen, or, off it (or behind the eye), on the screen's edge toward it, `mx`/`my` px in (its
 * label kept on screen: on-screen pass, "Planet a · 5.3 km" was cut at the right edge): the direction it lies in from the
 * view's centre, as the camera sees it (behind, the side to turn to).
 */
/** A dot's label on screen, px [proposal]: "Planet a · 5.3 km" in 11 px bold, and its line. */
export const DOT_LABEL = { w: 120, h: 18 } as const

export function edgePoint(eye: PerspectiveCamera, q: Vector3, w: number, h: number, mx = DOT_LABEL.w / 2 + 10, my = DOT_LABEL.h * 2): { x: number; y: number } {
  const v = _n.copy(q).applyMatrix4(eye.matrixWorldInverse)
  const e = eye.projectionMatrix.elements
  let dx = v.x * e[0]!
  let dy = v.y * e[5]!
  if (v.z < 0) (dx /= -v.z), (dy /= -v.z) // in front: its NDC
  const kx = Math.max(0.1, 1 - (2 * mx) / w) // a tiny view keeps a place (review: NaN under 140 × 72 px)
  const ky = Math.max(0.1, 1 - (2 * my) / h)
  // on screen: its place, held inside the margin (review: near the edge its label was cut, then it jumped as it pinned)
  if (v.z < 0 && Math.abs(dx) <= 1 && Math.abs(dy) <= 1) {
    const cx = Math.max(-kx, Math.min(kx, dx))
    const cy = Math.max(-ky, Math.min(ky, dy))
    return { x: ((cx + 1) / 2) * w, y: ((1 - cy) / 2) * h }
  }
  if (dx === 0 && dy === 0) dy = -1 // dead behind: the bottom edge
  const k = 1 / Math.max(Math.abs(dx) / kx, Math.abs(dy) / ky)
  return { x: ((dx * k + 1) / 2) * w, y: ((1 - dy * k) / 2) * h }
}

/**
 * Dots whose labels would touch step apart, the first kept (nearest first, as tagged): along a side edge up or down,
 * elsewhere sideways, toward the screen's centre (on-screen pass: the Sun and Planet a pinned 14 px apart, one label
 * over the other). Boxes are left as they are.
 */
export function spreadDots(views: readonly BracketView[], w: number, h: number): BracketView[] {
  const placed: BracketView[] = []
  const out: BracketView[] = []
  for (const v of views) {
    if (!v.dot) {
      out.push(v)
      continue
    }
    let { x, y } = v
    const side = x < w * 0.15 || x > w * 0.85
    // the way to step, chosen once (review: chosen each step, a dot on the centre line bounced back where it began)
    const sy = y > h / 2 ? -DOT_LABEL.h : DOT_LABEL.h
    const sx = x > w / 2 ? -DOT_LABEL.w : DOT_LABEL.w
    for (let i = 0; i < 12 && placed.some((p) => Math.abs(p.x - x) < DOT_LABEL.w && Math.abs(p.y - y) < DOT_LABEL.h); i++) {
      if (side) y += sy
      else x += sx
    }
    const d = { ...v, x, y }
    placed.push(d)
    out.push(d)
  }
  return out
}

/** Her world place and world velocity, m and m/s (the station's point under her plus her velocity relative to it). */
export function herWorld(p: BenchPilot, frames: Parameters<typeof bracketTargets>[0], stationId: string, t: number, pos: Vector3, vel: Vector3): void {
  frames.pose(stationId, t, _s)
  sceneToWorld(p.craft.position, _s, pos)
  stationPointVelocity(frames, stationId, p.craft.position, t, vel)
  const f = p.where.frame
  // her velocity relative to the station's point at her place, in the flight frame's axes (inertial, the world's):
  // both terms relative to the same locked body, so it drops out
  if (f) vel.add(_c.copy(p.ship.vel).sub(f.carrierVelocity(p.craft.position, _n, 0, p.ship.frame?.id)))
}

/** The bracket views from the tagged set, with the lock's line on the locked one; on toy, distances as real (`realDistance`). */
export function bracketViews(tagged: readonly Tagged[], lockId: string | null, her: { pos: Vector3; vel: Vector3 }, real: RealScale | null = null, herBody: string | null = null): BracketView[] {
  return tagged.map((g) => {
    let lock: string | null = null
    if (g.t.id === lockId) {
      const r = lockReadout(g.t.world.clone().sub(her.pos), g.t.velocity.clone().sub(her.vel), g.t.radius)
      lock = lockLine(r.speed, r.time)
    }
    return { id: g.t.id, cls: g.t.cls, label: `${g.t.name} · ${formatDistance(real ? real(g.t, g.distance, herBody) : g.distance)}`, x: g.x, y: g.y, size: g.dot ? 6 : g.px, lock, dot: g.dot === true }
  })
}

/** The body whose memorable places show: the one she is in the SOI of, while places are on (pseudo-real), else none. */
export function placesBody(p: Pick<BenchPilot, 'ship'>, on: boolean | undefined): string | null {
  return on ? (p.ship.frame?.id ?? null) : null
}

/** Room for the large bodies' dots beside the boxes: the Sun, the planets, their moons. */
export const MAX_DOTS = 8

export interface BracketSources {
  pilot: () => BenchPilot | undefined
  /** Memorable places of the body she is in the SOI of (pseudo-real only: the toy's ground is noise). */
  places?: boolean
}

export function mountHelmBrackets(container: HTMLElement, layer: StationLayer, s: BracketSources, real: () => number = () => performance.now()): () => void {
  const ui = mountBrackets(container, BRACKETS.max + MAX_DOTS)
  const labels = realLabelsCached()
  let lockId: string | null = null
  let drawnAt = -Infinity
  let shown = false
  const her = { pos: new Vector3(), vel: new Vector3() }
  const clear = () => void ((shown = false), ui.update([]))
  const f = (_dt: number, eye: PerspectiveCamera) => {
    const p = s.pilot()
    const sys = layer.system
    if (!p || !sys || !arView.on) return void (shown && clear()) // AR off: nothing shown, nothing computed
    drawnAt = real()
    shown = true
    eye.updateMatrixWorld()
    const w = container.clientWidth
    const h = container.clientHeight
    const t = layer.simTime
    const targets: Target[] = bracketTargets(sys.frames, layer.spec.id, layer.outside.station, t, layer.starRadiusM > 0 ? { radiusM: layer.starRadiusM } : undefined, placesBody(p, s.places))
    if (lockId && !targets.some((g) => g.id === lockId)) lockId = null
    const project = (q: Vector3) => projectPoint(eye, q, w, h)
    const pxPerRad = (eye.projectionMatrix.elements[5]! * h) / 2
    const tagged = selectBrackets(targets, eye.position, project, pxPerRad, lockId, p.craft.position, (q) => edgePoint(eye, q, w, h))
    if (lockId) herWorld(p, sys.frames, layer.spec.id, t, her.pos, her.vel)
    ui.update(spreadDots(bracketViews(tagged, lockId, her, labels(layer), p.ship.frame?.id ?? null), w, h))
  }
  const click = (e: PointerEvent) => {
    // only a click on the view itself (the canvas; the locked mouse's target): not one on a dialogue option or a hint
    if (e.button !== 0 || !shown || !(e.target instanceof HTMLCanvasElement)) return
    const r = container.getBoundingClientRect()
    const locked = document.pointerLockElement && container.contains(document.pointerLockElement)
    const x = locked ? container.clientWidth / 2 : e.clientX - r.left
    const y = locked ? container.clientHeight / 2 : e.clientY - r.top
    const id = ui.at(x, y)
    if (id) lockId = lockId === id ? null : id
  }
  container.addEventListener('pointerdown', click, true)
  const watch = setInterval(() => void (shown && real() - drawnAt > STALE_MS && clear()), STALE_MS / 2)
  layer.beforeOutside.add(f)
  return () => {
    clearInterval(watch)
    container.removeEventListener('pointerdown', click, true)
    layer.beforeOutside.delete(f)
    ui.dispose()
  }
}
