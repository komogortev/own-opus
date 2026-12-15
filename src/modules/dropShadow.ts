/**
 * PLAN S4 H4.4 cue 2, the drop shadow (owner, after flying the descent: "a shadow cast would help gauge the height"): a
 * contact mark straight down under the Tern along the local vertical, not the sun's shadow, so it reads at any sun angle
 * and at night (unlit, with a light rim). Its outline is her contact hull projected along the drop direction; it is laid
 * over the ground (each vertex at the ground's height under it, a little above), in the surface scene's body frame.
 */
import { PALETTE } from '@/render/palette'
import { BufferAttribute, BufferGeometry, Group, LineBasicMaterial, LineLoop, Mesh, MeshBasicMaterial, Quaternion, Vector3 } from 'three'

/** Points on the outline (resampled at equal arc length: a fixed mesh). */
export const SHADOW_RING = 48
/** Above the ground under each vertex, m (with a polygon offset: the drawn tiles sit within this of the analytic height). */
export const SHADOW_LIFT_M = 0.3

const _o = new Vector3()
const _e1 = new Vector3()
const _e2 = new Vector3()
const _p = new Vector3()
const _n = new Vector3()

/** Convex hull of 2D points (monotone chain), counter-clockwise. */
export function hull2d(xs: number[], ys: number[]): [number, number][] {
  const pts = xs.map((x, i) => [x, ys[i]] as [number, number]).sort((a, b) => a[0] - b[0] || a[1] - b[1])
  if (pts.length < 3) return pts
  const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const lower: [number, number][] = []
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop()
    lower.push(p)
  }
  const upper: [number, number][] = []
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i]
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop()
    upper.push(p)
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1))
}

/** `n` points at equal arc length round a closed polygon. */
export function resample(poly: [number, number][], n: number): [number, number][] {
  const len: number[] = []
  let total = 0
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    len.push(l)
    total += l
  }
  const out: [number, number][] = []
  let seg = 0
  let at = 0 // arc length at the start of `seg`
  for (let k = 0; k < n; k++) {
    const s = (k / n) * total
    while (seg < poly.length - 1 && at + len[seg] < s) at += len[seg++]
    const a = poly[seg]
    const b = poly[(seg + 1) % poly.length]
    const f = len[seg] > 0 ? (s - at) / len[seg] : 0
    out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f])
  }
  return out
}

export class DropShadow {
  /** In the surface scene (the planet's body frame); placed at the shadow's centre. */
  readonly group = new Group()
  /** The shadow's centre on the ground, body-frame metres (the ground point her centre drops to). */
  readonly centre = new Vector3()
  /** The outline's widest span, m (her hull's footprint across the drop direction). */
  extent = 0
  private readonly geometry = new BufferGeometry()
  private readonly rimGeometry = new BufferGeometry()
  private readonly fillMaterial = new MeshBasicMaterial({ color: PALETTE['yacht.shadow'], transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  private readonly rimMaterial = new LineBasicMaterial({ color: PALETTE['yacht.shadowRim'], transparent: true, opacity: 0.9, depthWrite: false })
  private readonly pos = new Float32Array((1 + 2 * SHADOW_RING) * 3)
  private readonly rimPos = new Float32Array(SHADOW_RING * 3)

  constructor(private readonly points: Float32Array) {
    // centre 0, mid ring 1..N, outer ring N+1..2N: a fan to the mid ring, quads out to the rim (a slope bends at the mid ring)
    const idx: number[] = []
    const N = SHADOW_RING
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N
      idx.push(0, 1 + i, 1 + j)
      idx.push(1 + i, 1 + N + i, 1 + N + j, 1 + i, 1 + N + j, 1 + j)
    }
    this.geometry.setIndex(idx)
    this.geometry.setAttribute('position', new BufferAttribute(this.pos, 3))
    this.rimGeometry.setAttribute('position', new BufferAttribute(this.rimPos, 3))
    const fill = new Mesh(this.geometry, this.fillMaterial)
    const rim = new LineLoop(this.rimGeometry, this.rimMaterial)
    fill.frustumCulled = rim.frustumCulled = false
    fill.renderOrder = rim.renderOrder = 1
    this.group.add(fill, rim)
    this.group.name = 'tern-drop-shadow'
  }

  /**
   * Places it: her centre `her` and orientation `q` (body frame), dropped along `down` (unit; the local vertical's down,
   * or for the known positive the sun's), onto the ground of radius `groundRadius(dir)` under each point.
   */
  update(her: Vector3, q: Quaternion, down: Vector3, groundRadius: (dir: Vector3) => number): void {
    // where her centre's drop meets the ground: the sphere of the ground's radius under her
    const rg = groundRadius(_n.copy(her).normalize())
    const b = her.dot(down)
    const c = her.lengthSq() - rg * rg
    const disc = b * b - c
    // the first crossing along the drop (negative when her centre is already under the ground sphere: the crossing is
    // above her then); none = the closest approach
    const t = disc >= 0 ? -b - Math.sqrt(disc) : -b
    this.centre.copy(her).addScaledVector(down, t)
    // the hull's outline across `down`
    _e1.set(1, 0, 0)
    if (Math.abs(_e1.dot(down)) > 0.9) _e1.set(0, 1, 0)
    _e1.addScaledVector(down, -_e1.dot(down)).normalize()
    _e2.crossVectors(_e1, down) // e1 × e2 = −down: the counter-clockwise outline faces up, away from the ground (review of the cues)
    const xs: number[] = []
    const ys: number[] = []
    const pts = this.points
    for (let i = 0; i < pts.length; i += 3) {
      _o.set(pts[i], pts[i + 1], pts[i + 2]).applyQuaternion(q)
      xs.push(_o.dot(_e1))
      ys.push(_o.dot(_e2))
    }
    const ring = resample(hull2d(xs, ys), SHADOW_RING)
    let ext = 0
    for (let i = 0; i < ring.length; i++) for (let j = i + 1; j < ring.length; j++) ext = Math.max(ext, Math.hypot(ring[i][0] - ring[j][0], ring[i][1] - ring[j][1]))
    this.extent = ext
    // laid on the ground: each vertex taken radially to the ground's height under it, lifted, relative to the centre
    const put = (x: number, y: number, into: Float32Array, at: number) => {
      _p.copy(this.centre).addScaledVector(_e1, x).addScaledVector(_e2, y)
      const dir = _n.copy(_p).normalize()
      _p.copy(dir).multiplyScalar(groundRadius(dir) + SHADOW_LIFT_M).sub(this.centre)
      into[at * 3] = _p.x
      into[at * 3 + 1] = _p.y
      into[at * 3 + 2] = _p.z
    }
    put(0, 0, this.pos, 0)
    for (let i = 0; i < SHADOW_RING; i++) {
      const [x, y] = ring[i]
      put(x * 0.5, y * 0.5, this.pos, 1 + i)
      put(x, y, this.pos, 1 + SHADOW_RING + i)
      this.rimPos[i * 3] = this.pos[(1 + SHADOW_RING + i) * 3]
      this.rimPos[i * 3 + 1] = this.pos[(1 + SHADOW_RING + i) * 3 + 1]
      this.rimPos[i * 3 + 2] = this.pos[(1 + SHADOW_RING + i) * 3 + 2]
    }
    this.group.position.copy(this.centre)
    ;(this.geometry.getAttribute('position') as BufferAttribute).needsUpdate = true
    ;(this.rimGeometry.getAttribute('position') as BufferAttribute).needsUpdate = true
  }

  /** The fill's triangles whose front faces the ground (culled from above): 0 when it is drawn the right way up. */
  facingDown(): number {
    const idx = this.geometry.getIndex()!.array
    const p = this.pos
    const a = new Vector3()
    const b = new Vector3()
    const c = new Vector3()
    const up = new Vector3().copy(this.centre).normalize()
    let n = 0
    for (let i = 0; i < idx.length; i += 3) {
      a.fromArray(p, idx[i] * 3)
      b.fromArray(p, idx[i + 1] * 3).sub(a)
      c.fromArray(p, idx[i + 2] * 3).sub(a)
      if (b.cross(c).dot(up) <= 0) n++
    }
    return n
  }

  /** The fill's material (unlit: it reads at night). */
  get material(): MeshBasicMaterial {
    return this.fillMaterial
  }

  dispose(): void {
    this.group.removeFromParent()
    this.geometry.dispose()
    this.rimGeometry.dispose()
    this.fillMaterial.dispose()
    this.rimMaterial.dispose()
  }
}
