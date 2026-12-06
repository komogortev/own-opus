import { describe, expect, it } from 'vitest'
import { bakeCornerAo, cornerIndex, type CornerAoOptions, type CornerAoPart } from './cornerAo'

const O: CornerAoOptions = { probe: 0.06, keep: [0.8, 0.6], floor: true }
const box = (at: [number, number, number], size: [number, number, number], opaque = true): CornerAoPart => ({ at, size, opaque })
/** Float32 → 2 decimals (0.6 is stored as 0.6000000238…). */
const r2 = (x: number) => Math.round(x * 100) / 100
const corners = (ao: Float32Array, part: number) => Array.from(ao.subarray(part * 8, part * 8 + 8), r2)

describe('entities/cornerAo (asset-t2)', () => {
  it('a box on the floor: its bottom corners are shut, its top corners open (known positive)', () => {
    const ao = bakeCornerAo([box([0, 0, 0], [1, 1, 1])], O)
    for (const x of [0, 1]) for (const z of [0, 1]) {
      expect(r2(ao[cornerIndex(x, 0, z)]!)).toBe(0.6)
      expect(r2(ao[cornerIndex(x, 1, z)]!)).toBe(1)
    }
  })

  it('without the floor, a lone box is open everywhere (negative control)', () => {
    expect(corners(bakeCornerAo([box([0, 0, 0], [1, 1, 1])], { ...O, floor: false }), 0)).toEqual([1, 1, 1, 1, 1, 1, 1, 1])
  })

  it('a box against a wall part: the corners on the touching side are shut, the far side stays open', () => {
    // a 1 m box at x 0, a wall slab right against its +x face (x 0.5 … 0.7), both off the floor
    const ao = bakeCornerAo([box([0, 1, 0], [1, 1, 1]), box([0.6, 0, 0], [0.2, 3, 3])], { ...O, floor: false })
    const b = corners(ao, 0)
    for (const y of [0, 1]) for (const z of [0, 1]) {
      expect(b[cornerIndex(1, y, z)]).toBe(0.6)
      expect(b[cornerIndex(0, y, z)]).toBe(1)
    }
  })

  it('a bolt or a glass pane never shades its neighbour', () => {
    const bolt = bakeCornerAo([box([0, 1, 0], [1, 1, 1]), box([0.52, 1, 0.52], [0.02, 0.02, 0.02])], { ...O, floor: false })
    expect(corners(bolt, 0)).toEqual([1, 1, 1, 1, 1, 1, 1, 1])
    const glass = bakeCornerAo([box([0, 1, 0], [1, 1, 1]), box([0.6, 0, 0], [0.2, 3, 3], false)], { ...O, floor: false })
    expect(corners(glass, 0)).toEqual([1, 1, 1, 1, 1, 1, 1, 1])
  })

  it('a rotated part is probed in its own frame: a box turned 90° about y keeps the floor shading at its base', () => {
    const ao = bakeCornerAo([{ at: [0, 0, 0], size: [2, 0.5, 0.3], rot: [0, Math.PI / 2, 0], opaque: true }], O)
    for (const x of [0, 1]) for (const z of [0, 1]) {
      expect(r2(ao[cornerIndex(x, 0, z)]!)).toBe(0.6)
      expect(r2(ao[cornerIndex(x, 1, z)]!)).toBe(1)
    }
  })
})
