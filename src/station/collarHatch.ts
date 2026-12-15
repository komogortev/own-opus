/**
 * The collar chambers' outer hatches, round (owner 2026-12-08: "the dock door should match the ring it shows outside,
 * keep the floor"; his sketch: a circle split down the middle). Each collar's hatch is the bore of its ring outside
 * (`COLLAR_BORE_M`, 2.4 m) on the tube's axis: the floor cuts it flat (1 m below the axis) and the ceiling meets its
 * top. Two half leaves part sideways into the wall; a caution ring frames it as the face ring does outside.
 *
 * Walking out stays blocked whatever the leaves do: a hidden threshold collider fills the opening (`passages.ts`), until
 * boarding the mated Tern lands. Only dock 3's hatch has a key that opens it (`game/ternKey.ts`).
 */
import { DoubleSide, Group, Mesh, MeshToonMaterial, Shape, ShapeGeometry, type Object3D, type Texture } from 'three'
import { EXTERIOR } from '@/entities/defs/stationExterior'
import { PALETTE, type PaletteSlot } from '@/render/palette'
import { COLLAR_BORE_M } from '@/universe/dockingContract'
import { RING } from '@/universe/stationShape'
import { PASSAGE } from './passages'

/** The hatch's radius (the collar's bore), its floor and its top, m relative to the tube's axis (station y `RING.y`). */
export const HATCH = { r: COLLAR_BORE_M, floor: PASSAGE.floorY - RING.y, top: PASSAGE.ceilY - RING.y, ring: 0.25, openS: 0.8 } as const

type P2 = [number, number]

/**
 * The arc of radius `r` from θ0 to θ1 (rad, from +x), kept inside the band floor ≤ y ≤ top: points outside are
 * dropped and the crossings put in their place, so a shape built on it runs flat along the floor.
 */
export function arcInBand(r: number, th0: number, th1: number, floor: number, top: number, steps = 48): P2[] {
  const out: P2[] = []
  const at = (t: number): P2 => [r * Math.cos(t), r * Math.sin(t)]
  const inside = (p: P2) => p[1] >= floor - 1e-9 && p[1] <= top + 1e-9
  let prev: P2 | undefined
  for (let i = 0; i <= steps; i++) {
    const p = at(th0 + ((th1 - th0) * i) / steps)
    if (prev && inside(prev) !== inside(p)) {
      const y = inside(prev) ? (p[1] < floor ? floor : top) : prev[1] < floor ? floor : top
      const x = Math.sign(prev[0] + p[0] || 1) * Math.sqrt(Math.max(0, r * r - y * y))
      out.push([x, y])
    }
    if (inside(p)) out.push(p)
    prev = p
  }
  return out
}

/** The left leaf (x ≤ 0) as a polygon: the left half of the circle, cut by the floor and the top. */
export function leafOutline(side: -1 | 1): P2[] {
  const { r, floor, top } = HATCH
  const arc = side < 0 ? arcInBand(r, Math.PI / 2, (3 * Math.PI) / 2, floor, top) : arcInBand(r, -Math.PI / 2, Math.PI / 2, floor, top)
  const y0 = Math.max(-r, floor)
  const y1 = Math.min(r, top)
  return side < 0 ? [[0, y1], ...arc, [0, y0]] : [[0, y0], ...arc, [0, y1]]
}

/** The wall round one leaf inside the square opening (±r wide, floor to top): the square minus the half circle. */
export function surroundOutline(side: -1 | 1): P2[] {
  const { r, floor, top } = HATCH
  const s = side
  const arc = s < 0 ? arcInBand(r, Math.PI / 2, (3 * Math.PI) / 2, floor, top) : arcInBand(r, Math.PI / 2, -Math.PI / 2, floor, top)
  const y1 = Math.min(r, top)
  return [[s * r, top], [0, top], ...(y1 < top ? [[0, y1] as P2] : []), ...arc, [s * r, floor]]
}

const shape = (pts: readonly P2[]) => new Shape(pts.map(([x, y]) => ({ x, y }) as never))

export interface CollarHatch {
  readonly id: string
  /** The hatch's centre on the floor, station metres (where a key must be close). */
  readonly sill: [number, number, number]
  /** 0 shut … 1 open, eased toward the target at `HATCH.openS` a full travel. */
  readonly open: number
  setTarget(open: boolean): void
}

export class CollarHatches {
  readonly group = new Group()
  private readonly hatches: (CollarHatch & { leaves: [Object3D, Object3D]; target: number; value: number })[] = []
  private readonly mats: MeshToonMaterial[] = []

  constructor(parent: Object3D, ramp: Texture | null = null) {
    this.group.name = 'collar-hatches'
    const mat = (slot: PaletteSlot) => {
      const m = new MeshToonMaterial({ color: PALETTE[slot], gradientMap: ramp, side: DoubleSide })
      this.mats.push(m)
      return m
    }
    const leafMat = mat('tmpl.recess')
    const wallMat = mat('tmpl.panel')
    const ringMat = mat('tmpl.code.caution')
    EXTERIOR.docks.forEach((th, k) => {
      const g = new Group()
      g.name = `hatch:dock-${k + 1}`
      const r = PASSAGE.collarFace
      g.position.set(r * Math.sin(th), RING.y, r * Math.cos(th))
      g.rotation.y = th // local x = along the ring (cos θ, 0, −sin θ), local z = outward
      const leaves = ([-1, 1] as const).map((s): Object3D => {
        const m = new Mesh(new ShapeGeometry(shape(leafOutline(s))), leafMat)
        m.name = `leaf${s < 0 ? 'L' : 'R'}`
        m.position.z = PASSAGE.wall / 2 // inside the wall's thickness: a parted leaf hides in it
        g.add(m)
        return m
      }) as [Object3D, Object3D]
      for (const s of [-1, 1] as const) {
        const m = new Mesh(new ShapeGeometry(shape(surroundOutline(s))), wallMat)
        m.name = `surround${s < 0 ? 'L' : 'R'}`
        m.position.z = -0.01
        g.add(m)
      }
      const ringShape = shape([...arcInBand(HATCH.r + HATCH.ring, 0, Math.PI, HATCH.floor, HATCH.top), ...arcInBand(HATCH.r, Math.PI, 0, HATCH.floor, HATCH.top)])
      const ring = new Mesh(new ShapeGeometry(ringShape), ringMat)
      ring.name = 'ring'
      ring.position.z = -0.02
      g.add(ring)
      for (const half of [-1, 1]) {
        // the ring's lower quarters, down to the floor on each side
        const lo = shape([...arcInBand(HATCH.r + HATCH.ring, half < 0 ? Math.PI : 0, half < 0 ? (3 * Math.PI) / 2 : -Math.PI / 2, HATCH.floor, HATCH.top), ...arcInBand(HATCH.r, half < 0 ? (3 * Math.PI) / 2 : -Math.PI / 2, half < 0 ? Math.PI : 0, HATCH.floor, HATCH.top)])
        const m = new Mesh(new ShapeGeometry(lo), ringMat)
        m.name = `ringLo${half < 0 ? 'L' : 'R'}`
        m.position.z = -0.02
        g.add(m)
      }
      this.group.add(g)
      const sill: [number, number, number] = [(r - 0.6) * Math.sin(th), PASSAGE.floorY, (r - 0.6) * Math.cos(th)]
      const h = {
        id: `dock-${k + 1}`,
        sill,
        leaves,
        target: 0,
        value: 0,
        get open() {
          return this.value
        },
        setTarget(open: boolean) {
          this.target = open ? 1 : 0
        },
      }
      this.hatches.push(h)
    })
    parent.add(this.group)
  }

  hatch(id: string): CollarHatch {
    const h = this.hatches.find((x) => x.id === id)
    if (!h) throw new Error(`collarHatch: no ${id}`)
    return h
  }

  /** Each frame: every hatch's leaves toward its target. */
  frame(dt: number): void {
    for (const h of this.hatches) {
      const step = dt / HATCH.openS
      h.value = h.target > h.value ? Math.min(h.target, h.value + step) : Math.max(h.target, h.value - step)
      h.leaves[0].position.x = -h.value * HATCH.r
      h.leaves[1].position.x = h.value * HATCH.r
    }
  }

  dispose(): void {
    this.group.removeFromParent()
    this.group.traverse((o) => (o as Mesh).geometry?.dispose())
    for (const m of this.mats) m.dispose()
  }
}
