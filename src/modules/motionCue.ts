/**
 * The motion cue (readouts R2, `docs/research/flight-readouts.md` §3 item 2; owner 2026-12-14: "Accept all eight",
 * "start R2"; his words: "stop vs motion with thin air streams"). Thin strokes in the air, sparse dust out of it, fixed
 * in what she steers by (F4 a: the ground under her in air, the body she is locked to in space; within the station's
 * reach, the station, as her gauge), so they stream past at her speed relative to it and are gone when she stops.
 *
 *  - Air [proposal]: within the ground's reach (she steers by the ground) of a body that is not a moon. The world has
 *    no atmosphere data yet (the sky dome is vacuum everywhere); the Moon has none.
 *  - Density and stroke length scale with her gauge's share (the same ratio as the arc), capped at 1, the length also
 *    at the air's travel in `CUE.streakS`; under
 *    `CUE.stop`, or under `CUE.minSpeed`, nothing is drawn, so "stopped" reads as an empty sky and an empty arc.
 *  - Tier 1 (F5 a): it does not follow the AR switch.
 *
 * Particles live as offsets from the eye in a box of half-size `CUE.half`, moved by −v·dt and wrapped, so the field is
 * fixed in the carrier and never needs spawning. Strokes nearer than `CUE.minDist` are left out (the outside pass's near
 * plane reaches 30 m), and so are those under the ground plane below the eye. Drawn in the outside pass (depth with her
 * hull), one `LineSegments`, unlit.
 */
import { BufferAttribute, BufferGeometry, LineBasicMaterial, LineSegments, Vector3 } from 'three'
import { paint } from '@/render/palette'

/**
 * Tunables [proposal]: count, box half-size m, nearest stroke m (depth along the view when the eye's forward is given),
 * stop share, stroke lengths m at full share, and the fastest the field streams, m/s: past it (between bodies, km/s)
 * a frame would wrap the box and the strokes flicker, so the field moves at this speed and the share says how fast;
 * and no stroke is longer than the air moves in `streakS` s, so each moves a sixth of its length a frame at 60 fps (owner,
 * flying R5: on V near the ground the gauge reads full against the approach limit while she slows to ~9 m/s, and by share
 * alone the strokes stayed 16 m long, moving 1 % of it a frame: "long strides of air" that looked frozen); and under
 * `minSpeed` m/s none at all (owner: "Yes, under 10 m/s": below it a stroke is under 1 m, a speck that reads as debris).
 */
export const CUE = { count: 180, half: 110, minDist: 32, stop: 0.02, windLen: 16, dustLen: 1.2, maxStream: 600, streakS: 0.1, minSpeed: 10 } as const

export interface CueInput {
  /** The eye, the scene's metres. */
  eye: Vector3
  /** Her velocity relative to what she steers by, the scene's axes, m/s; null: no cue (not flying). */
  vRel: Vector3 | null
  /** Her gauge's share (`BenchPilot.gaugeFill`). */
  share: number
  /** In air: wind strokes; out of it: dust. */
  air: boolean
  /** The local vertical, the scene's axes (unit), or null (no ground). */
  up: Vector3 | null
  /** The eye's height over the ground under it, m (Infinity: none). */
  floor: number
  /** The eye's view direction (unit, the scene's axes): strokes nearer than `CUE.minDist` in depth are left out. */
  forward?: Vector3 | null
}

const _d = new Vector3()
const _p = new Vector3()
const _e = new Vector3()

export class MotionCue {
  readonly object: LineSegments
  /** Strokes drawn on the last update. */
  shown = 0
  /** The last update's stroke direction (unit, the scene's axes) and kind, for tests and the HUD. */
  readonly direction = new Vector3()
  kind: 'wind' | 'dust' | 'none' = 'none'
  private readonly rel: Float32Array
  private readonly pos: BufferAttribute
  private readonly windMat = new LineBasicMaterial({ color: paint('hud.wind'), transparent: true, opacity: 0.55, depthWrite: false })
  private readonly dustMat = new LineBasicMaterial({ color: paint('hud.dust'), transparent: true, opacity: 0.45, depthWrite: false })

  constructor(seed = 1) {
    this.rel = new Float32Array(CUE.count * 3)
    let s = seed >>> 0 || 1
    const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1
    for (let i = 0; i < this.rel.length; i++) this.rel[i] = rnd() * CUE.half
    const g = new BufferGeometry()
    this.pos = new BufferAttribute(new Float32Array(CUE.count * 6), 3)
    g.setAttribute('position', this.pos)
    g.setDrawRange(0, 0)
    this.object = new LineSegments(g, this.windMat)
    this.object.frustumCulled = false // positions are rewritten each frame round the eye
    this.object.renderOrder = 1 // after her hull: the strokes do not write depth
  }

  update(dt: number, i: CueInput): void {
    const g = this.object.geometry
    const v = i.vRel
    const speed = v ? v.length() : 0
    if (!v || !(i.share >= CUE.stop) || !(speed >= CUE.minSpeed)) {
      this.shown = 0
      this.kind = 'none'
      g.setDrawRange(0, 0)
      return
    }
    const step = Math.min(dt, 0.1) // a long frame (tab away) does not jump the field
    const H = CUE.half
    const r = this.rel
    const stream = Math.min(speed, CUE.maxStream) / speed
    for (let k = 0; k < r.length; k += 3) {
      for (let a = 0; a < 3; a++) {
        let x = r[k + a]! - v.getComponent(a) * stream * step
        x = ((((x + H) % (2 * H)) + 2 * H) % (2 * H)) - H
        r[k + a] = x
      }
    }
    const share = Math.min(1, i.share)
    const n = Math.ceil(CUE.count * share)
    const len = Math.min((i.air ? CUE.windLen : CUE.dustLen) * share, Math.min(speed, CUE.maxStream) * CUE.streakS)
    const dir = _d.copy(v).divideScalar(speed)
    const out = this.pos.array as Float32Array
    let m = 0
    for (let j = 0; j < n; j++) {
      _p.set(r[j * 3]!, r[j * 3 + 1]!, r[j * 3 + 2]!)
      if (i.forward ? Math.min(_p.dot(i.forward), _e.copy(_p).addScaledVector(dir, len).dot(i.forward)) < CUE.minDist && _p.dot(i.forward) > -len : _p.length() < CUE.minDist) continue
      if (i.up && Number.isFinite(i.floor) && _p.dot(i.up) < -i.floor) continue // under the ground plane
      const o = m * 6
      out[o] = i.eye.x + _p.x
      out[o + 1] = i.eye.y + _p.y
      out[o + 2] = i.eye.z + _p.z
      out[o + 3] = out[o]! + dir.x * len
      out[o + 4] = out[o + 1]! + dir.y * len
      out[o + 5] = out[o + 2]! + dir.z * len
      m++
    }
    this.pos.needsUpdate = true
    g.setDrawRange(0, m * 2)
    this.object.material = i.air ? this.windMat : this.dustMat
    this.shown = m
    this.direction.copy(dir)
    this.kind = i.air ? 'wind' : 'dust'
  }

  dispose(): void {
    this.object.removeFromParent()
    this.object.geometry.dispose()
    this.windMat.dispose()
    this.dustMat.dispose()
  }
}
