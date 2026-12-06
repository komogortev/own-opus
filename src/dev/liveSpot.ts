/**
 * Live layout (dev only): after a rebuild his feet may stand inside a wall that was not there before. `solidAt` tests
 * a standing body (radius 0.3 m, knee to head) against the layout's colliding boxes, turned walls in their own axes;
 * `freeSpotNear` walks rings outward on the same deck until a spot is free and has floor under it.
 * The room furniture is not in the layout boxes; the walker's own collision pushes him off a table.
 */
import { probeGround, type SectorBox } from '@/station/sectorLayout'

const RADIUS = 0.3
const KNEE = 0.35
const HEAD = 1.7
const RING_STEP = 0.25
const MAX_R = 8

/** True if a body standing with its feet at (x, feetY, z) overlaps a colliding, non-floor box. */
export function solidAt(boxes: readonly SectorBox[], x: number, feetY: number, z: number): boolean {
  for (const b of boxes) {
    if (!b.collide || b.walkable || b.gate) continue // a floor holds him up; a gate is open unless an episode closes it
    const [cx, cy, cz] = b.center
    const [hx, hy, hz] = b.half
    if (cy + hy < feetY + KNEE || cy - hy > feetY + HEAD) continue
    let dx = x - cx
    let dz = z - cz
    if (b.rotY) {
      // A three.js turn about Y by r maps local (lx, lz) to (lx·cos r + lz·sin r, −lx·sin r + lz·cos r); invert it.
      const c = Math.cos(b.rotY)
      const s = Math.sin(b.rotY)
      ;[dx, dz] = [dx * c - dz * s, dx * s + dz * c]
    }
    if (Math.abs(dx) < hx + RADIUS && Math.abs(dz) < hz + RADIUS) return true
  }
  return false
}

/** `feet` if free, else the nearest free spot with floor within 0.4 m of the same height; null if none within 8 m. */
export function freeSpotNear(boxes: readonly SectorBox[], feet: readonly [number, number, number]): [number, number, number] | null {
  const [x, y, z] = feet
  const ok = (px: number, pz: number) => {
    if (solidAt(boxes, px, y, pz)) return null
    const g = probeGround(boxes, px, y, pz)
    return g.ground !== null && Math.abs(g.ground - y) <= 0.4 ? g.ground : null
  }
  if (!solidAt(boxes, x, y, z)) return [x, y, z]
  for (let r = RING_STEP; r <= MAX_R; r += RING_STEP) {
    const n = Math.max(8, Math.round((2 * Math.PI * r) / RING_STEP))
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 2 * Math.PI
      const px = x + r * Math.cos(a)
      const pz = z + r * Math.sin(a)
      const ground = ok(px, pz)
      if (ground !== null) return [px, ground, pz]
    }
  }
  return null
}
