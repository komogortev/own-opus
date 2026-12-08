// @vitest-environment happy-dom
/**
 * Owner L69a/L71 (2026-12-06): walking into the standing bed's zone locks him into it, back to the pad and facing the
 * console; W/A/S/D do nothing while he is held, E lets him go a step forward (out of the zone), and walking back in
 * holds him again. Known negative first: without a seat the same keys walk him well across the floor.
 */
import { describe, expect, it } from 'vitest'
import { Box3, Group, Mesh, PerspectiveCamera, Vector3 } from 'three'
import type { EntityDef } from '@/entities/types'
import type { Seat } from './source'
import { BenchWalk, SEAT_STEP } from './walk'
import { yardLayout } from './yard'

const def: EntityDef = { def: 'x', collider: { mode: 'none' }, instancing: 'unique', parts: [{ name: 'post', prim: { kind: 'box' }, at: [8, 0, 8], size: [0.2, 1, 0.2], slot: 'yacht.hull' }] }
// rev 41's bed, moved to the stage floor: pad face at z -0.24 facing -z, he stands in front of it
const BED: Seat = { name: 'pilotBed', zone: { center: [0, 0.9, -0.6], half: [0.4, 1, 0.35] }, stand: [0, 0, -0.55], facing: [0, 0, -1] }

async function bench(seats: Seat[]) {
  const figure = new Group()
  figure.add(new Mesh())
  new Group().add(figure)
  const canvas = document.createElement('canvas')
  document.body.appendChild(canvas)
  const foot = new Box3(new Vector3(-1, 0, -1), new Vector3(1, 2, 1))
  const w = await BenchWalk.create(new PerspectiveCamera(), canvas, figure, document.createElement('div'), yardLayout(def, [], foot, 'all'), [], foot, foot.clone())
  w.setSeats(seats)
  return w
}
const hold = (w: BenchWalk, code: string, frames: number) => {
  window.dispatchEvent(new KeyboardEvent('keydown', { code }))
  for (let i = 0; i < frames; i++) w.update(1 / 60)
  window.dispatchEvent(new KeyboardEvent('keyup', { code }))
}
const at = (w: BenchWalk) => new Vector3(w.walker.position.x, w.walker.feetY, w.walker.position.z)

describe('seats (L69a)', () => {
  it('known negative: with no seat, W/A/S/D walk him across the floor', async () => {
    const w = await bench([])
    w.walker.placeAt({ x: 0, y: 0, z: -0.55 }, { x: 0, y: 0, z: -1 })
    const p0 = at(w)
    for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) hold(w, k, 20)
    hold(w, 'KeyW', 40)
    expect(at(w).distanceTo(p0)).toBeGreaterThan(0.5)
    expect(w.seated).toBeNull()
    w.dispose()
  })

  it('walking into the zone locks him at the pad facing the console; W/A/S/D do not move him', async () => {
    const w = await bench([BED])
    w.walker.placeAt({ x: 0, y: 0, z: 1.5 }, { x: 0, y: 0, z: -1 }) // behind the bed's zone, walking -z into it
    hold(w, 'KeyW', 90)
    expect(w.seated?.name).toBe('pilotBed')
    const p0 = at(w)
    expect(p0.x).toBeCloseTo(0, 2)
    expect(p0.z).toBeCloseTo(-0.55, 2)
    expect(w.walker.heading.z).toBeLessThan(-0.99)
    for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space']) hold(w, k, 30)
    expect(at(w).distanceTo(p0)).toBeLessThan(1e-3)
    expect(w.toggleView()).toBe(false) // Tab does not take him out of the seat into the orbit
    w.dispose()
  })

  it('E lets him go a step forward and he walks on free; walking back into the zone holds him again', async () => {
    const w = await bench([BED])
    w.walker.placeAt({ x: 0, y: 0, z: 1.5 }, { x: 0, y: 0, z: -1 })
    hold(w, 'KeyW', 90)
    expect(w.seated).not.toBeNull()
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' }))
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' }))
    expect(w.seated).toBeNull()
    expect(at(w).z).toBeCloseTo(-0.55 - SEAT_STEP, 2)
    hold(w, 'KeyW', 60) // on toward the console: free
    expect(w.seated).toBeNull()
    expect(at(w).z).toBeLessThan(-1.5)
    hold(w, 'KeyS', 90) // back into the zone: held again
    expect(w.seated?.name).toBe('pilotBed')
    w.dispose()
  })
})
