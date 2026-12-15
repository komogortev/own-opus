/** The Tern key on dock 3's floor (owner 2026-12-08: "Here: I1+I2 core + floor pickup"). */
import { describe, expect, it } from 'vitest'
import { Scene } from 'three'
import { TERN_KEY, moveItem, type ItemState, type ItemWhere } from '@/inventory/items'
import { PASSAGE, WALK_BOXES } from '@/station/passages'
import { StoryLog } from './storyLog'
import { TERN_KEY_POINT_ID, ternKeyFloorPoint, ternKeyFob, ternKeyReach, ternKeySeed, withTernKey } from './ternKey'
import type { InteractionOptions } from './interaction'

/** The save's item side (the real one is `MemoryWorldSave`, tested in experiences/saveItems.test.ts). */
class MemoryWorldSave {
  private held: ItemState[]
  constructor(seed: { items: ItemState[] }) {
    this.held = seed.items
  }
  items = () => this.held
  move = (item: string, where: ItemWhere, now: number) => void (this.held = moveItem(this.held, item, where, now))
  hasKey = (k: string) => this.held.some((s) => s.item === k && s.where.holder === 'player')
  grantKey = (k: string) => this.move(k, { holder: 'player' }, 0)
}

const [kx, ky, kz] = ternKeyFloorPoint()
const at = (dx: number, dz: number, dy = 0) => ({ x: kx + dx, y: ky + dy, z: kz + dz })

function opts(feet: { x: number; y: number; z: number }, used: string[]): InteractionOptions {
  return {
    pawns: () => [],
    feet: () => feet,
    dialogOpen: () => false,
    hasDialog: () => false,
    canChat: () => false,
    point: () => undefined,
    usePoint: () => void used.push('other'),
    approach: () => {},
    render: () => {},
    story: new StoryLog(),
  }
}

describe('Tern key on dock 3’s floor', () => {
  it('lies on a walkable floor inside dock 3’s collar chamber, by the hatch', () => {
    expect(ky).toBe(PASSAGE.floorY)
    expect(Math.hypot(kx, kz)).toBeGreaterThan(PASSAGE.armEnd)
    expect(Math.hypot(kx, kz)).toBeLessThan(PASSAGE.collarFace)
    expect(kz).toBeLessThan(0) // the −z spoke: dock 3
    // a walkable box whose top is the floor and whose footprint (turned by rotY) holds the point
    const onFloorAt = (kx: number, kz: number) => WALK_BOXES.some((b) => {
      if (!b.walkable || b.rotX) return false
      if (Math.abs(b.center[1] + b.half[1] - ky) > 1e-6) return false
      const c = Math.cos(-(b.rotY ?? 0))
      const s = Math.sin(-(b.rotY ?? 0))
      const dx = kx - b.center[0]
      const dz = kz - b.center[2]
      const lx = dx * c + dz * s
      const lz = -dx * s + dz * c
      return Math.abs(lx) <= b.half[0] && Math.abs(lz) <= b.half[2]
    })
    expect(onFloorAt(kx, kz)).toBe(true)
    // KNOWN NEGATIVE: 3 m further out along the axis is past the shut hatch, in space
    const out = (Math.hypot(kx, kz) + 3) / Math.hypot(kx, kz)
    expect(onFloorAt(kx * out, kz * out)).toBe(false)
  })

  it('F in reach picks it up: the save moves it to the player, and it is no longer in reach', () => {
    const save = new MemoryWorldSave({ items: [ternKeySeed()] })
    const used: string[] = []
    const o = withTernKey(save, () => 7, opts(at(1, 0), used))
    expect(o.point()?.id).toBe(TERN_KEY_POINT_ID)
    expect(save.hasKey(TERN_KEY.id)).toBe(false)
    o.usePoint()
    expect(save.hasKey(TERN_KEY.id)).toBe(true)
    expect(save.items()[0]!.since).toBe(7)
    expect(used).toEqual([])
    expect(o.point()).toBeUndefined()
  })

  it('KNOWN NEGATIVES: out of reach, or a deck away, it is not offered and F uses the other point', () => {
    const save = new MemoryWorldSave({ items: [ternKeySeed()] })
    expect(ternKeyReach(save, at(2.6, 0))).toBeUndefined()
    expect(ternKeyReach(save, at(0, 0, 3))).toBeUndefined()
    const used: string[] = []
    const o = withTernKey(save, () => 0, opts(at(5, 0), used))
    o.point()
    o.usePoint()
    expect(used).toEqual(['other'])
    expect(save.hasKey(TERN_KEY.id)).toBe(false)
  })

  it('the fob shows while it lies there, hides once taken', () => {
    const scene = new Scene()
    const save = new MemoryWorldSave({ items: [ternKeySeed()] })
    const fob = ternKeyFob(scene, save)
    const mesh = scene.getObjectByName('tern-key-fob')!
    expect(mesh.visible).toBe(true)
    const o = withTernKey(save, () => 0, opts(at(0.5, 0), []), fob)
    o.point()
    o.usePoint() // the pickup redraws it
    expect(mesh.visible).toBe(false)
    fob.dispose()
    expect(scene.getObjectByName('tern-key-fob')).toBeUndefined()
  })
})

describe('the key opens dock 3’s hatch (owner 2026-12-08: "approaching with the key does not open dock and ship doors")', () => {
  const sill: [number, number, number] = [kx + 1, ky, kz]
  const door = () => {
    const d = { sill, open: undefined as boolean | undefined, setTarget: (b: boolean) => void (d.open = b) }
    return d
  }
  it('held and within 3 m of the sill → open; held and 4 m off → shut; not held, at the sill → shut', () => {
    const save = new MemoryWorldSave({ items: [ternKeySeed()] })
    const d = door()
    const near = opts({ x: sill[0], y: sill[1], z: sill[2] + 1 }, [])
    withTernKey(save, () => 0, near, undefined, d).point()
    expect(d.open).toBe(false) // known negative: the key still on the floor
    save.grantKey(TERN_KEY.id)
    withTernKey(save, () => 0, near, undefined, d).point()
    expect(d.open).toBe(true)
    withTernKey(save, () => 0, opts({ x: sill[0], y: sill[1], z: sill[2] + 4 }, []), undefined, d).point()
    expect(d.open).toBe(false)
  })
})
