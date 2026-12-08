// @vitest-environment happy-dom
/**
 * Owner L30 (2026-12-06): in walk mode he walks as the game's player body (`subjectFigure`, as StationLayer draws it),
 * on the walker's capsule with the walk cycle, faded as the camera pulls in; the box figure is back in inspect and in
 * shots. Known negative first: in inspect the body is hidden and the box figure shows.
 */
import { describe, expect, it } from 'vitest'
import { Box3, Group, Mesh, PerspectiveCamera, Vector3, type Object3D } from 'three'
import type { EntityDef } from '@/entities/types'
import { BenchWalk } from './walk'
import { yardLayout } from './yard'

const boxDef: EntityDef = { def: 'x', collider: { mode: 'none' }, instancing: 'unique', parts: [{ name: 'crate', prim: { kind: 'box' }, at: [0, 0, 0], size: [2, 2, 2], slot: 'yacht.hull' }] }
const bodyOf = (root: Group): Object3D | undefined => root.children.find((c) => c.name === 'player')

async function bench() {
  const root = new Group()
  const figure = new Group()
  figure.add(new Mesh())
  root.add(figure)
  const canvas = document.createElement('canvas')
  document.body.appendChild(canvas)
  const foot = new Box3(new Vector3(-1, 0, -1), new Vector3(1, 2, 1))
  const layout = yardLayout(boxDef, [], foot, 'all')
  const w = await BenchWalk.create(new PerspectiveCamera(), canvas, figure, document.createElement('div'), layout, [], foot, foot.clone())
  return { root, figure, w }
}

describe('walk body (L30)', () => {
  it('known negative: in inspect the body is hidden and the box figure shows', async () => {
    const { root, figure, w } = await bench()
    w.walker.placeAt({ x: 2.5, y: 0, z: 0 }, { x: -1, y: 0, z: 0 })
    expect(w.toggleView()).toBe(true)
    w.update(1 / 60)
    expect(w.mode).toBe('inspect')
    expect(bodyOf(root)?.visible).toBe(false)
    expect(figure.visible).toBe(true)
    w.dispose()
  })

  it('walk: the player body rides the capsule and walks; the box figure steps out; dispose takes the body away', async () => {
    const { root, figure, w } = await bench()
    w.walker.placeAt({ x: 6, y: 0, z: 0 }, { x: 1, y: 0, z: 0 })
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }))
    for (let i = 0; i < 30; i++) w.update(1 / 60)
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }))
    const body = bodyOf(root)!
    expect(body).toBeDefined()
    expect(body.visible).toBe(true)
    expect(figure.visible).toBe(false)
    expect(body.position.distanceTo(w.walker.position)).toBeLessThan(1e-6)
    expect(w.walker.distanceWalked).toBeGreaterThan(0.5) // the walk cycle's clock moved
    w.hideBody()
    expect(body.visible).toBe(false)
    w.dispose()
    expect(bodyOf(root)).toBeUndefined()
  })
})
