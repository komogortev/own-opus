/** Owner L6 (2026-12-06), keys per L70: Tab toggles walk ↔ inspect, inspect orbits the asset's bounds centre and reaches past the wide preset. */
import { Box3, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { ModeSwitch, REACH_M, orbitSeat } from './modes'

const footprint = new Box3(new Vector3(-1.7, 0, -8), new Vector3(1.7, 4, 8)) // a hull on the stage
const whole = new Box3(new Vector3(-504, 0, -504), new Vector3(504, 600, 504)) // and its 1 km sail
const near = new Vector3(4, 0, 0) // 2.3 m off the hull's side
const far = new Vector3(20, 0, 0)

describe('bench modes', () => {
  it('Tab near the asset switches to inspect, Tab again back to walk', () => {
    const m = new ModeSwitch()
    expect(m.mode).toBe('walk')
    expect(m.toggle(near, footprint, whole, 35, 16 / 9)).toBe(true)
    expect(m.mode).toBe('inspect')
    expect(m.toggle(near, footprint, whole, 35, 16 / 9)).toBe(true)
    expect(m.mode).toBe('walk')
    expect(m.seat).toBeNull()
  })

  it('known positive: Tab out of reach does nothing', () => {
    const m = new ModeSwitch()
    expect(far.x - footprint.max.x).toBeGreaterThan(REACH_M)
    expect(m.toggle(far, footprint, whole, 35, 16 / 9)).toBe(false)
    expect(m.mode).toBe('walk')
  })

  it('the orbit target is the whole bounds centre, and its max distance fits the whole sail', () => {
    const m = new ModeSwitch()
    m.toggle(near, footprint, whole, 35, 16 / 9)
    expect(m.seat!.target.toArray()).toEqual(whole.getCenter(new Vector3()).toArray())
    expect(m.seat!.target.toArray()).toEqual([0, 300, 0])
    const radius = whole.getSize(new Vector3()).length() / 2
    expect(m.seat!.maxDistance).toBeGreaterThan(m.seat!.distance)
    expect(m.seat!.distance).toBeGreaterThan(radius / Math.sin((35 * Math.PI) / 360)) // the whole box fits the frame
  })

  it('the hint says Tab switches the views and F uses (L70; F since 2026-12-08)', () => {
    const m = new ModeSwitch()
    expect(m.hint(near, footprint)).toMatch(/^Tab inspect · F use/)
    expect(m.hint(far, footprint)).not.toMatch(/inspect/)
    expect(m.hint(far, footprint)).toMatch(/F use/)
    m.toggle(near, footprint, whole, 35, 1)
    expect(m.hint(near, footprint)).toMatch(/^Tab walk/)
    expect(m.hint(near, footprint)).not.toMatch(/\bE\b/)
    expect(orbitSeat(whole, 35, 1).target.y).toBe(300)
  })
})
