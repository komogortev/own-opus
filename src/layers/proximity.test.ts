import { describe, expect, it } from 'vitest'
import { ProximityTracker, type BandEvent } from './proximity'

// fov 90° → tan(45°) = 1, so fraction = radius / distance.
const FOV = 90
const body = (x: number) => ({ id: 'p', position: { x, y: 0, z: 0 }, radius: 1 })
const at = (x: number) => ({ position: { x, y: 0, z: 0 }, fovDeg: FOV })

describe('ProximityTracker', () => {
  it('enters at `enter`, leaves only below `exit` (hysteresis), one event per edge', () => {
    const t = new ProximityTracker([{ id: 'near', enter: 0.1, exit: 0.05 }])
    const seen: BandEvent[] = []
    t.on((e) => seen.push(e))
    t.update(at(-20), [body(0)], 0) // f = 0.05 → outside
    expect(seen).toEqual([])
    t.update(at(-10), [body(0)], 0) // f = 0.1 → enter
    expect(seen).toEqual([{ bodyId: 'p', band: 'near', inside: true }])
    t.update(at(-15), [body(0)], 0) // f ≈ 0.067: between exit and enter → stays
    t.update(at(-12), [body(0)], 0)
    expect(seen.length).toBe(1)
    t.update(at(-21), [body(0)], 0) // f ≈ 0.048 < exit → leave
    expect(seen[1]).toEqual({ bodyId: 'p', band: 'near', inside: false })
    // Negative control: from outside, the same in-between fraction does NOT enter.
    t.update(at(-15), [body(0)], 0)
    expect(seen.length).toBe(2)
  })

  it('predictive band enters early on fast approach; the plain band does not', () => {
    const bands = [
      { id: 'pre', enter: 0.1, exit: 0.05, predictive: true },
      { id: 'plain', enter: 0.1, exit: 0.05 },
    ]
    const t = new ProximityTracker(bands, 1)
    t.update(at(-100), [body(0)], 0)
    // 50 units in 1 s → closing 50/s; ahead distance = 50 − 50 = 0 → Infinity
    const ev = t.update(at(-50), [body(0)], 1)
    expect(ev.map((e) => e.band)).toEqual(['pre'])
    expect(t.get('p')!.closingSpeed).toBeCloseTo(50, 9)
    // Negative control: the same position reached slowly (no closing speed) enters neither band.
    const slow = new ProximityTracker(bands, 1)
    slow.update(at(-50), [body(0)], 0)
    expect(slow.get('p')!.bands).toEqual([])
  })

  it('resetMotion: a teleport is not read as closing speed', () => {
    const t = new ProximityTracker([{ id: 'pre', enter: 0.1, exit: 0.05, predictive: true }], 1)
    t.update(at(-1000), [body(0)], 1 / 60)
    t.resetMotion()
    t.update(at(-50), [body(0)], 1 / 60) // jumped 950 units in one step
    expect(t.get('p')!.closingSpeed).toBe(0)
    expect(t.get('p')!.bands).toEqual([])
    // Known positive: without the reset the same jump enters the band.
    const u = new ProximityTracker([{ id: 'pre', enter: 0.1, exit: 0.05, predictive: true }], 1)
    u.update(at(-1000), [body(0)], 1 / 60)
    u.update(at(-50), [body(0)], 1 / 60)
    expect(u.get('p')!.bands).toEqual(['pre'])
  })

  it('rejects a band whose exit is above its enter', () => {
    expect(() => new ProximityTracker([{ id: 'bad', enter: 0.1, exit: 0.2 }])).toThrow(/exit/)
  })
})

describe('ProximityTracker: distance / altitude metrics', () => {
  // radius 2, SOI 16; viewer on the −x axis.
  const big = (soiRadius?: number) => ({ id: 'p', position: { x: 0, y: 0, z: 0 }, radius: 2, soiRadius })

  it('altitude band (radius scale): enters at ≤ enter, leaves only above exit, one event per edge', () => {
    const t = new ProximityTracker([{ id: 'low', metric: 'altitude', scale: 'radius', enter: 1, exit: 1.5 }])
    const seen: BandEvent[] = []
    t.on((e) => seen.push(e))
    t.update(at(-6), [big()], 0) // altitude 4 = 2 radii → outside
    expect(seen).toEqual([])
    t.update(at(-4), [big()], 0) // altitude 2 = 1 radius → enter
    expect(seen).toEqual([{ bodyId: 'p', band: 'low', inside: true }])
    expect(t.get('p')!.altitude).toBeCloseTo(2, 9)
    t.update(at(-5), [big()], 0) // 1.5 radii: at exit → stays
    expect(seen.length).toBe(1)
    t.update(at(-5.2), [big()], 0) // 1.6 radii → leave
    expect(seen[1]).toEqual({ bodyId: 'p', band: 'low', inside: false })
    // Negative control: from outside, the in-between altitude does NOT enter.
    t.update(at(-4.5), [big()], 0)
    expect(seen.length).toBe(2)
  })

  it('soi scale reads the body soiRadius; a body without one is never inside', () => {
    const band = { id: 'soi', metric: 'distance' as const, scale: 'soi' as const, enter: 1, exit: 1.05 }
    const t = new ProximityTracker([band])
    t.update(at(-15), [big(16)], 0)
    expect(t.get('p')!.bands).toEqual(['soi'])
    t.update(at(-16.5), [big(16)], 0) // 1.03 × SOI: hysteresis keeps it
    expect(t.get('p')!.bands).toEqual(['soi'])
    t.update(at(-17), [big(16)], 0) // 1.06 × SOI → out
    expect(t.get('p')!.bands).toEqual([])
    // Negative control: the same position, no soiRadius → never inside, even touching the body.
    const u = new ProximityTracker([band])
    u.update(at(-2.5), [big(undefined)], 0)
    expect(u.get('p')!.bands).toEqual([])
  })

  it('distance metric does not disturb the screen bands in the same tracker', () => {
    const screenOnly = new ProximityTracker([{ id: 'near', enter: 0.1, exit: 0.05 }])
    const mixed = new ProximityTracker([
      { id: 'near', enter: 0.1, exit: 0.05 },
      { id: 'close', metric: 'distance', enter: 30, exit: 35 },
    ])
    for (const x of [-100, -40, -20, -10, -25, -50]) {
      screenOnly.update(at(x), [body(0)], 0)
      mixed.update(at(x), [body(0)], 0)
      expect(mixed.has('p', 'near')).toBe(screenOnly.has('p', 'near'))
    }
  })

  it('predictive distance band enters early on a fast approach', () => {
    const band = { id: 'pre', metric: 'distance' as const, enter: 50, exit: 60, predictive: true }
    const t = new ProximityTracker([band], 1)
    t.update(at(-120), [body(0)], 0)
    t.update(at(-90), [body(0)], 1) // closing 30/s → ahead 60
    expect(t.get('p')!.bands).toEqual([])
    t.update(at(-70), [body(0)], 0.5) // closing 40/s → ahead 30 ≤ 50 → enter
    expect(t.get('p')!.bands).toEqual(['pre'])
    // Negative control: same position, not predictive → outside.
    const plain = new ProximityTracker([{ ...band, predictive: false }], 1)
    plain.update(at(-120), [body(0)], 0)
    plain.update(at(-70), [body(0)], 1)
    expect(plain.get('p')!.bands).toEqual([])
  })

  it('rejects a distance band whose exit is below its enter', () => {
    expect(() => new ProximityTracker([{ id: 'bad', metric: 'distance', enter: 10, exit: 5 }])).toThrow(/exit/)
  })
})
