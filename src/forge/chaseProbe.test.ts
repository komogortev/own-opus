// @vitest-environment happy-dom
/**
 * Owner L51 (2026-12-06): backed against a wall, the walk camera never shows the wall's far side; stepping away brings
 * the chase back. Known negatives first: one ray slips past a wall edge the fat probe catches, and the pawn's own
 * chase mount (floor 0.4 m) lands behind a wall he is backed against: the hazard the eye view removes.
 */
import { describe, expect, it } from 'vitest'
import { Box3, Group, Mesh, PerspectiveCamera, Vector3 } from 'three'
import type { EntityDef } from '@/entities/types'
import { BenchWalk } from './walk'
import { yardLayout } from './yard'
import { CHASE_BACK, CHASE_FLOOR, PROBE_RADIUS, eyeView, fatProbe, type V3 } from './chaseProbe'

// a wall plane at z = 1 spanning x >= 0.1 only: its edge is 0.1 m beside a ray along +z from the origin
const edgeWall = (from: V3, dir: V3, max: number) => {
  if (dir.z <= 0) return max
  const t = (1 - from.z) / dir.z
  return t >= 0 && t <= max && from.x + dir.x * t >= 0.1 ? t : max
}

describe('fatProbe (L51)', () => {
  it('known negative: the single ray slips past the edge; the fat probe stops at it', () => {
    const o = { x: 0, y: 0, z: 0 }, d = { x: 0, y: 0, z: 1 }
    expect(edgeWall(o, d, 4)).toBe(4)
    expect(fatProbe(edgeWall)(o, d, 4)).toBeCloseTo(1, 6)
    expect(PROBE_RADIUS).toBeGreaterThan(0.1)
  })
  it('open space: the fat probe returns max', () => {
    expect(fatProbe(() => 9)({ x: 0, y: 1, z: 0 }, { x: 0, y: 0.3, z: 0.95 }, 9)).toBe(9)
  })
  it('eye view has hysteresis: in at the floor, out only past CHASE_BACK', () => {
    expect(eyeView(false, 1)).toBe(false)
    expect(eyeView(false, CHASE_FLOOR)).toBe(true)
    expect(eyeView(true, (CHASE_FLOOR + CHASE_BACK) / 2)).toBe(true)
    expect(eyeView(true, CHASE_BACK)).toBe(false)
  })
})

// a wall behind him: he faces -z, the chase looks from +z. Wall face at z = 0.37 (capsule radius 0.35).
const FACE = 0.37
const def: EntityDef = { def: 'x', collider: { mode: 'none' }, instancing: 'unique', parts: [{ name: 'wall', prim: { kind: 'box' }, at: [0, 1.5, FACE + 0.1], size: [6, 3, 0.2], slot: 'yacht.hull' }] }

async function bench() {
  const figure = new Group()
  figure.add(new Mesh())
  new Group().add(figure)
  const canvas = document.createElement('canvas')
  document.body.appendChild(canvas)
  const foot = new Box3(new Vector3(-3, 0, -3), new Vector3(3, 3, 3))
  const camera = new PerspectiveCamera()
  const w = await BenchWalk.create(camera, canvas, figure, document.createElement('div'), yardLayout(def, [], foot, 'all'), [], foot, foot.clone())
  return { w, camera }
}
const hold = (w: BenchWalk, code: string, frames: number) => {
  window.dispatchEvent(new KeyboardEvent('keydown', { code }))
  for (let i = 0; i < frames; i++) w.update(1 / 60)
  window.dispatchEvent(new KeyboardEvent('keyup', { code }))
}

describe('walk camera backed against a wall (L51)', () => {
  it('the pawn chase lands behind the wall; the camera goes to his eye, on his side; stepping away restores the chase', async () => {
    const { w, camera } = await bench()
    w.walker.placeAt({ x: 0, y: 0, z: -2 }, { x: 0, y: 0, z: -1 })
    hold(w, 'KeyS', 150) // back into the wall
    for (let i = 0; i < 30; i++) w.update(1 / 60)
    expect(w.walker.position.z).toBeGreaterThan(FACE - 0.4) // pressed against it
    // known negative: the shared pawn's own mount sits past the wall face
    const pawn = (w as unknown as { pawn: { cameraMount(o: unknown, dt: number): { position: Vector3 } } }).pawn
    const m = pawn.cameraMount({ position: new Vector3(), target: new Vector3(), up: new Vector3() }, 1 / 60)
    expect(m.position.z).toBeGreaterThan(FACE)
    w.update(1 / 60)
    expect(w.eye).toBe(true)
    expect(camera.position.z).toBeLessThan(FACE)
    expect(camera.position.y).toBeGreaterThan(1.5) // at his eye, not the floor
    hold(w, 'KeyW', 90) // step away from the wall
    for (let i = 0; i < 60; i++) w.update(1 / 60)
    expect(w.eye).toBe(false)
    expect(camera.position.z).toBeLessThan(FACE)
    expect(camera.position.distanceTo(new Vector3(w.walker.position.x, w.walker.position.y + 0.8, w.walker.position.z))).toBeGreaterThan(CHASE_BACK)
    w.dispose()
  })
})
