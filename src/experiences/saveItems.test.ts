/** Inventory I2 (`docs/plans/inventory.md`; owner 2026-12-08: "Here: I1+I2 core + floor pickup"): the save carries items. */
import { describe, expect, it } from 'vitest'
import { TERN_KEY, type ItemState } from '@/inventory/items'
import { MemoryWorldSave } from './contract'

const onFloor: ItemState = { item: TERN_KEY.id, where: { holder: 'place', place: 'dock-3', point: [1, 2, 3] }, since: 0 }

describe('I2 the save carries items', () => {
  it('a seeded floor key is not held; grantKey moves it to the player once, with its time', () => {
    let t = 10
    const save = new MemoryWorldSave({ items: [onFloor], now: () => t })
    expect(save.hasKey(TERN_KEY.id)).toBe(false) // known negative: lying on the floor is not holding it
    t = 42
    save.grantKey(TERN_KEY.id)
    expect(save.hasKey(TERN_KEY.id)).toBe(true)
    expect(save.items()).toEqual([{ item: TERN_KEY.id, where: { holder: 'player' }, since: 42 }])
    t = 50
    save.grantKey(TERN_KEY.id)
    expect(save.items()).toHaveLength(1)
    expect(save.items()[0]!.since).toBe(42) // granting twice keeps the one item, untouched
  })

  it('move puts it back on the floor: no longer held', () => {
    const save = new MemoryWorldSave({ items: [onFloor] })
    save.move(TERN_KEY.id, { holder: 'player' }, 1)
    save.move(TERN_KEY.id, { holder: 'place', place: 'dock-3', point: [0, 0, 0] }, 2)
    expect(save.hasKey(TERN_KEY.id)).toBe(false)
  })

  it('the seed is copied: moving does not write through to the caller’s list', () => {
    const seed = [onFloor]
    const save = new MemoryWorldSave({ items: seed })
    save.grantKey(TERN_KEY.id)
    expect(seed[0]!.where.holder).toBe('place')
  })
})
