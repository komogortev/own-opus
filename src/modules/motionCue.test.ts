import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { CUE, MotionCue, type CueInput } from './motionCue'
import { cueInput } from './motionCueMount'
import type { BenchPilot } from '@/forge/pilot'

const at = (o: Partial<CueInput>): CueInput => ({ eye: new Vector3(), vRel: new Vector3(0, 0, -50), share: 1, air: true, up: null, floor: Infinity, ...o })

function segments(c: MotionCue): { a: Vector3; b: Vector3 }[] {
  const p = c.object.geometry.getAttribute('position').array as Float32Array
  const out = []
  for (let k = 0; k < c.shown; k++) out.push({ a: new Vector3(p[k * 6], p[k * 6 + 1], p[k * 6 + 2]), b: new Vector3(p[k * 6 + 3], p[k * 6 + 4], p[k * 6 + 5]) })
  return out
}

describe('motion cue (readouts R2)', () => {
  it('stopped, or under the stop share, draws nothing; KNOWN POSITIVE moving draws', () => {
    const c = new MotionCue()
    c.update(1 / 60, at({ vRel: new Vector3() }))
    expect(c.shown).toBe(0)
    expect(c.object.geometry.drawRange.count).toBe(0)
    c.update(1 / 60, at({ share: CUE.stop / 2 }))
    expect(c.shown).toBe(0)
    c.update(1 / 60, at({ vRel: null }))
    expect(c.kind).toBe('none')
    c.update(1 / 60, at({}))
    expect(c.shown).toBeGreaterThan(CUE.count * 0.8)
    expect(c.object.geometry.drawRange.count).toBe(c.shown * 2)
    c.dispose()
  })

  it('the field is fixed in what she steers by: the eye moves at v, the strokes stay; KNOWN POSITIVE with v not passed they ride with the eye', () => {
    const matched = (vField: Vector3) => {
      const c = new MotionCue(7)
      const v = new Vector3(3, -2, 40)
      const dt = 1 / 60
      const eye = new Vector3(100, 20, -30)
      c.update(dt, at({ eye: eye.clone(), vRel: vField.clone() }))
      const before = segments(c).map((s) => s.a)
      eye.addScaledVector(v, dt)
      c.update(dt, at({ eye: eye.clone(), vRel: vField.clone() }))
      const after = segments(c).map((s) => s.a)
      const hit = after.filter((p) => before.some((q) => q.distanceTo(p) < 1e-3)).length
      c.dispose()
      return hit / after.length
    }
    expect(matched(new Vector3(3, -2, 40))).toBeGreaterThan(0.95)
    expect(matched(new Vector3(0, 0, -40))).toBeLessThan(0.05) // a field moved by the wrong v (above the 10 m/s cut)
  })

  it('strokes point along her motion; their length goes with her share; wind long, dust short', () => {
    const c = new MotionCue()
    const v = new Vector3(100, 0, -300) // fast enough that the streak cap (below) does not bite
    c.update(1 / 60, at({ vRel: v, share: 0.5 }))
    const s = segments(c)[0]!
    const d = s.b.clone().sub(s.a)
    expect(d.length()).toBeCloseTo(CUE.windLen * 0.5, 4)
    expect(d.normalize().dot(v.clone().normalize())).toBeCloseTo(1, 6)
    expect(c.kind).toBe('wind')
    c.update(1 / 60, at({ vRel: v, share: 3, air: false }))
    expect(segments(c)[0]!.b.clone().sub(segments(c)[0]!.a).length()).toBeCloseTo(CUE.dustLen, 4) // share capped at 1
    expect(c.kind).toBe('dust')
    // half the share, about half the strokes
    c.update(1 / 60, at({ share: 0.5 }))
    expect(c.shown).toBeLessThanOrEqual(Math.ceil(CUE.count / 2))
    c.dispose()
  })

  it('a stroke is no longer than the air moves in CUE.streakS: slow under a high share (V near the ground) they shorten, not hang (owner: "long strides of air" on V)', () => {
    const c = new MotionCue()
    // on V near the ground the gauge reads 1.00 (her closing speed against the approach limit) while she moves 12 m/s
    const v = new Vector3(0, -12, 0)
    c.update(1 / 60, at({ vRel: v, share: 1 }))
    const len = segments(c)[0]!.b.clone().sub(segments(c)[0]!.a).length()
    expect(len).toBeCloseTo(12 * CUE.streakS, 4)
    c.update(1 / 60, at({ vRel: v, share: 1, air: false })) // dust too
    expect(segments(c)[0]!.b.clone().sub(segments(c)[0]!.a).length()).toBeCloseTo(Math.min(CUE.dustLen, 12 * CUE.streakS), 4)
    c.dispose()
  })

  it('under 10 m/s against what she steers by, no strokes, at any share (owner: "Yes, under 10 m/s"; 4.png: specks at 47 m)', () => {
    const c = new MotionCue()
    for (const air of [true, false]) {
      c.update(1 / 60, at({ vRel: new Vector3(0, -9.9, 0), share: 1, air }))
      expect(c.shown).toBe(0)
      expect(c.kind).toBe('none')
      c.update(1 / 60, at({ vRel: new Vector3(0, -10.1, 0), share: 1, air }))
      expect(c.shown).toBeGreaterThan(0)
    }
    c.dispose()
  })

  it('KNOWN POSITIVE: the same measure at full share and 300 m/s reads the full 16 m (the cap bites only below 160 m/s)', () => {
    const c = new MotionCue()
    c.update(1 / 60, at({ vRel: new Vector3(0, -300, 0), share: 1 }))
    const len = segments(c)[0]!.b.clone().sub(segments(c)[0]!.a).length()
    expect(len).toBeCloseTo(CUE.windLen, 4)
    c.dispose()
  })

  it('none nearer than the outside pass can draw, none under the ground below the eye', () => {
    const c = new MotionCue()
    const eye = new Vector3(5, 5, 5)
    c.update(1 / 60, at({ eye, up: new Vector3(0, 1, 0), floor: 4 }))
    const s = segments(c)
    expect(s.length).toBeGreaterThan(0)
    for (const { a } of s) {
      expect(a.distanceTo(eye)).toBeGreaterThanOrEqual(CUE.minDist)
      expect(a.y - eye.y).toBeGreaterThanOrEqual(-4)
    }
    c.update(1 / 60, at({ eye, up: null }))
    expect(segments(c).some(({ a }) => a.y - eye.y < -4)).toBe(true) // KNOWN POSITIVE: without a ground, below too
    c.dispose()
  })

  it('with the view direction given, none nearer than the near plane in depth, either end', () => {
    const c = new MotionCue(5)
    const fwd = new Vector3(0, 0, -1)
    c.update(1 / 60, at({ vRel: new Vector3(0, 0, 50), forward: fwd }))
    const s = segments(c)
    expect(s.length).toBeGreaterThan(0)
    for (const { a, b } of s) {
      const da = a.dot(fwd), db = b.dot(fwd)
      if (da > -a.distanceTo(b)) expect(Math.min(da, db)).toBeGreaterThanOrEqual(CUE.minDist) // a stroke wholly behind the eye is not drawn in view
    }
    // KNOWN POSITIVE: by distance alone some strokes sit nearer than the near plane in depth
    c.update(0, at({ vRel: new Vector3(0, 0, 50) }))
    expect(segments(c).some(({ a, b }) => Math.min(a.dot(fwd), b.dot(fwd)) < CUE.minDist && a.dot(fwd) > 0)).toBe(true)
    c.dispose()
  })

  it('between bodies (km/s) the field streams at its fastest, not wrapped into noise', () => {
    const c = new MotionCue(9)
    const v = new Vector3(0, 0, -20_000)
    c.update(1 / 60, at({ vRel: v }))
    const a = segments(c).map((s) => s.a)
    c.update(1 / 60, at({ vRel: v }))
    const b = segments(c).map((s) => s.a)
    const moved = b.filter((p) => a.some((q) => q.distanceTo(p.clone().add(new Vector3(0, 0, -CUE.maxStream / 60))) < 1e-3)).length
    expect(moved / b.length).toBeGreaterThan(0.9)
    expect(c.direction.z).toBeCloseTo(-1, 9)
    c.dispose()
  })

  it('a long frame does not jump the field', () => {
    const c = new MotionCue(3)
    c.update(0.1, at({}))
    const a = segments(c).map((s) => s.a)
    c.update(0, at({}))
    const b = segments(c).map((s) => s.a)
    c.update(5, at({}))
    const d = segments(c).map((s) => s.a)
    expect(a.length).toBe(b.length)
    const shift = d.filter((p) => b.some((q) => q.distanceTo(p.clone().add(new Vector3(0, 0, -5))) < 1e-3)).length // 50 m/s × 0.1 s
    expect(shift / d.length).toBeGreaterThan(0.9)
    c.dispose()
  })
})

describe('the cue from her pilot', () => {
  const pilot = (steeredBy: string, id: string | null) =>
    ({
      steeredBy,
      craft: { position: new Vector3(0, 0, 0) },
      ship: { frame: id ? { id } : null, ground: id ? {} : null, altitude: 120 },
      motionInCraft: (o: Vector3) => o.set(0, -40, 0),
      upInCraft: (o: Vector3) => (id ? o.set(0, 1, 0) : null),
      gaugeFill: () => 0.7,
    }) as unknown as BenchPilot
  it('wind only within the ground reach of a body with air; dust otherwise; nothing off the helm', () => {
    const eye = new Vector3()
    expect(cueInput(pilot('ground', 'planet-a'), eye)).toMatchObject({ air: true, share: 0.7, floor: 120 })
    expect(cueInput(pilot('ground', 'planet-a'), new Vector3(30, -8, 0)).floor).toBe(112) // the chase eye 8 m under her
    expect(cueInput(pilot('ground', 'moon'), eye).air).toBe(false)
    expect(cueInput(pilot('station', 'planet-a'), eye).air).toBe(false)
    expect(cueInput(pilot('none', null), eye)).toMatchObject({ air: false, up: null, floor: Infinity })
    expect(cueInput(undefined, eye).vRel).toBeNull()
  })
})
