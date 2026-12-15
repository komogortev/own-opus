/**
 * Inventory I1 + I2 (`docs/plans/inventory.md`; owner 2026-12-08: "Here: I1+I2 core + floor pickup"). Known positives
 * and negatives per the plan's slice table.
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { KEY_REACH_M, TERN_KEY, holderItems, keyNear, moveItem, placeItems, type ItemState } from './items'

const onFloor: ItemState = { item: TERN_KEY.id, where: { holder: 'place', place: 'dock-3', point: [1, 2, 3] }, since: 0 }

describe('I1 item core', () => {
  it('keyNear: within the reach opens, 3.01 m does not', () => {
    expect(keyNear([0, 0, 0], [3, 0, 0])).toBe(true)
    expect(keyNear([0, 0, 0], [3.01, 0, 0])).toBe(false)
    expect(KEY_REACH_M).toBe(3)
  })

  it('holders: the key with the courier is not the player’s; on the floor it is the place’s', () => {
    const withCourier = moveItem([], TERN_KEY.id, { holder: 'npc', npc: 'dock-courier' }, 1)
    expect(holderItems(withCourier, { holder: 'player' })).toEqual([])
    expect(holderItems(withCourier, { holder: 'npc', npc: 'dock-courier' })).toHaveLength(1)
    expect(holderItems(withCourier, { holder: 'npc', npc: 'someone-else' })).toEqual([])
    expect(placeItems([onFloor], 'dock-3')).toHaveLength(1)
    expect(placeItems([onFloor], 'dock-1')).toEqual([])
  })

  it('moveItem copies: the input list and its points are untouched', () => {
    const before = [onFloor]
    const after = moveItem(before, TERN_KEY.id, { holder: 'player' }, 5)
    expect(before[0]!.where.holder).toBe('place')
    expect(after).toEqual([{ item: TERN_KEY.id, where: { holder: 'player' }, since: 5 }])
  })

  it('items.ts imports nothing; known positive: the same read names a planted three import', () => {
    const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'items.ts'), 'utf8')
    expect(ts.preProcessFile(src, true, true).importedFiles).toEqual([])
    expect(ts.preProcessFile(`import { Mesh } from 'three'\n${src}`, true, true).importedFiles.map((f) => f.fileName)).toEqual(['three'])
  })
})

