/**
 * Round collar hatches (owner 2026-12-08: "the dock door should match the ring it shows outside, keep the floor").
 * Known positives: main's hatch was a flat wall with a 2.8 m caution panel; without the hidden threshold the opening
 * would let him walk out into space.
 */
import { describe, expect, it } from 'vitest'
import { Scene } from 'three'
import { EXTERIOR } from '@/entities/defs/stationExterior'
import { COLLAR_BORE_M } from '@/universe/dockingContract'
import { RING } from '@/universe/stationShape'
import { CollarHatches, HATCH, arcInBand, leafOutline, surroundOutline } from './collarHatch'
import { PASSAGE, PASSAGE_BOXES, collarThreshold } from './passages'

/** Point-in-polygon (even-odd). */
const inside = (pts: readonly [number, number][], x: number, y: number) => {
  let c = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i]!
    const [xj, yj] = pts[j]!
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c
  }
  return c
}

describe('collar hatch: round, the floor kept', () => {
  it('the bore’s radius on the tube’s axis; flat on the floor, its top at the ceiling', () => {
    expect(HATCH.r).toBe(COLLAR_BORE_M)
    expect(HATCH.floor).toBeCloseTo(PASSAGE.floorY - RING.y, 9)
    expect(HATCH.top).toBeCloseTo(PASSAGE.ceilY - RING.y, 9)
    for (const s of [-1, 1] as const) {
      const ys = leafOutline(s).map((p) => p[1])
      expect(Math.min(...ys)).toBeCloseTo(HATCH.floor, 9) // flat on the floor
      expect(Math.max(...ys)).toBeLessThanOrEqual(HATCH.top + 1e-9)
    }
  })

  it('the leaves are the circle: in at 0.9 r on the diagonals, out at the square’s corners (the surround has those)', () => {
    const L = leafOutline(-1)
    const R = leafOutline(1)
    const d = 0.9 * HATCH.r * Math.SQRT1_2
    expect(inside(L, -d, d)).toBe(true)
    expect(inside(R, d, d)).toBe(true)
    expect(inside(R, d, -0.5)).toBe(true)
    const corner = HATCH.r * 0.97
    expect(inside(R, corner, HATCH.top - 0.05)).toBe(false)
    expect(inside(surroundOutline(1), corner, HATCH.top - 0.05)).toBe(true)
    expect(inside(surroundOutline(1), 0.3, 0.3)).toBe(false) // the surround leaves the circle open
  })

  it('arcInBand drops what is below the floor and lands on it exactly', () => {
    const pts = arcInBand(2.4, Math.PI, 2 * Math.PI, -1, 2.4)
    expect(Math.min(...pts.map((p) => p[1]))).toBeCloseTo(-1, 9)
    expect(pts.every((p) => p[1] >= -1 - 1e-9)).toBe(true)
  })

  it('leaves part into the wall as it opens; shut is the known negative', () => {
    const scene = new Scene()
    const h = new CollarHatches(scene)
    const g = scene.getObjectByName('hatch:dock-3')!
    const left = g.getObjectByName('leafL')!
    h.frame(1)
    expect(left.position.x).toBeCloseTo(0, 9)
    h.hatch('dock-3').setTarget(true)
    h.frame(HATCH.openS / 2)
    expect(h.hatch('dock-3').open).toBeCloseTo(0.5, 9)
    h.frame(HATCH.openS)
    expect(left.position.x).toBeCloseTo(-HATCH.r, 9)
    expect(h.hatch('dock-1').open).toBe(0)
    h.dispose()
    expect(scene.getObjectByName('collar-hatches')).toBeUndefined()
  })

  it('every collar’s face wall is open on the bore, and a hidden threshold collides across it', () => {
    for (const th of EXTERIOR.docks) {
      const r = PASSAGE.collarFace + PASSAGE.wall / 2
      const at = (u: number): [number, number] => [r * Math.sin(th) + u * Math.cos(th), r * Math.cos(th) - u * Math.sin(th)]
      // dock 3's threshold is the runtime's (it lifts when the hatch is fully open, for boarding the Tern): shut, it is there
      const dock3 = th === EXTERIOR.docks[2]
      const pool = dock3 ? [...PASSAGE_BOXES, collarThreshold(th)] : PASSAGE_BOXES
      const hits = (u: number, pred: (b: (typeof PASSAGE_BOXES)[number]) => boolean, from: readonly (typeof PASSAGE_BOXES)[number][] = pool) => {
        const [x, z] = at(u)
        return from.filter(pred).some((b) => Math.abs(x - b.center[0]) <= b.half[0] + 1e-6 && Math.abs(z - b.center[2]) <= b.half[2] + 1e-6 && b.center[1] - b.half[1] < PASSAGE.floorY + 1 && b.center[1] + b.half[1] > PASSAGE.floorY + 1)
      }
      // drawn wall: none in the opening, still there past it
      expect(hits(0, (b) => b.kind === 'wall' && !b.hidden)).toBe(false)
      expect(hits(COLLAR_BORE_M + 0.3, (b) => b.kind === 'wall' && !b.hidden)).toBe(true)
      // the threshold: collides, hidden (KNOWN POSITIVE: without it nothing collides in the opening)
      expect(hits(0, (b) => b.collide && !!b.hidden)).toBe(true)
      expect(hits(0, (b) => b.collide && !b.hidden && b.kind !== 'floor' && b.kind !== 'roof')).toBe(false)
      expect(hits(0, (b) => b.collide && !!b.hidden, PASSAGE_BOXES)).toBe(!dock3) // dock 3's is not in the static layout
    }
  })
})
