/**
 * Free roam starts at dock 3, by the Tern key (owner 2026-12-14: "set new spawning in the dock3 near the key"): no walk
 * from the lift on every test flight. The Mozart runs (New game, Zoo) keep theirs: their director places him at each
 * episode's start.
 *
 * Gates: the spawn lies within 2 m of the key and at least 0.8 m off it, on dock 3's walkable floor (a box top, and his
 * body stands there: no fall, no push); it faces the key and the hatch the Tern mates at; F there picks the key up with
 * no step. KNOWN POSITIVE: the old spawn by the lift (`SECTOR_SPAWN`) fails the distance check.
 */
import { describe, expect, it } from 'vitest'
import { TERN_KEY, moveItem, type ItemState, type ItemWhere } from '@/inventory/items'
import { PASSAGE, WALK_BOXES } from '@/station/passages'
import { SECTOR_SPAWN } from '@/station/sectorLayout'
import { StationPhysics } from '@/station/StationPhysics'
import { StationWalker } from '@/station/StationWalker'
import { StationLayer } from '@/station/StationLayer'
import { EXTERIOR } from '@/entities/defs/stationExterior'
import { StoryLog } from './storyLog'
import { TERN_KEY_POINT_ID, dock3Spawn, spawnFor, ternKeyFloorPoint, ternKeySeed, withTernKey } from './ternKey'
import type { InteractionOptions } from './interaction'

const DT = 1 / 60
const [kx, ky, kz] = ternKeyFloorPoint()
const plan = (p: readonly number[]) => Math.hypot(p[0]! - kx, p[2]! - kz)

/** A walkable box whose top is the floor at `y` and whose footprint (turned by rotY) holds (x, z). */
const onFloorAt = (x: number, y: number, z: number) =>
  WALK_BOXES.some((b) => {
    if (!b.walkable || b.rotX) return false
    if (Math.abs(b.center[1] + b.half[1] - y) > 1e-6) return false
    const c = Math.cos(-(b.rotY ?? 0))
    const s = Math.sin(-(b.rotY ?? 0))
    const dx = x - b.center[0]
    const dz = z - b.center[2]
    return Math.abs(dx * c + dz * s) <= b.half[0] && Math.abs(-dx * s + dz * c) <= b.half[2]
  })

class Save {
  private held: ItemState[] = [ternKeySeed()]
  items = () => this.held
  move = (item: string, where: ItemWhere, now: number) => void (this.held = moveItem(this.held, item, where, now))
}

function opts(feet: { x: number; y: number; z: number }): InteractionOptions {
  return {
    pawns: () => [],
    feet: () => feet,
    dialogOpen: () => false,
    hasDialog: () => false,
    canChat: () => false,
    point: () => undefined,
    usePoint: () => {},
    approach: () => {},
    render: () => {},
    story: new StoryLog(),
  }
}

describe('Free roam spawns at dock 3, by the Tern key', () => {
  it('KNOWN POSITIVE: the old spawn by the lift is far from the key', () => {
    expect(plan(SECTOR_SPAWN.feet)).toBeGreaterThan(2)
  })

  it('within 2 m of the key, clear of it, on dock 3’s floor, facing the key and the hatch', () => {
    const { feet, heading } = dock3Spawn()
    const d = plan(feet)
    console.info(`[dock 3 spawn] feet ${feet.map((v) => v.toFixed(2)).join(', ')}; ${d.toFixed(2)} m from the key (old spawn ${plan(SECTOR_SPAWN.feet).toFixed(1)} m)`)
    expect(d).toBeLessThanOrEqual(2)
    expect(d).toBeGreaterThanOrEqual(0.8)
    expect(feet[1]).toBe(PASSAGE.floorY)
    expect(onFloorAt(feet[0], feet[1], feet[2])).toBe(true)
    // inside the station: short of the hatch (the Tern lies beyond it)
    expect(Math.hypot(feet[0], feet[2])).toBeLessThan(PASSAGE.collarFace - 0.5)
    expect(Math.hypot(heading[0], heading[1], heading[2])).toBeCloseTo(1, 6)
    expect(heading[1]).toBe(0)
    // toward the key: within 60° of its bearing
    const toKey = [kx - feet[0], kz - feet[2]]
    const cosKey = (heading[0] * toKey[0]! + heading[2] * toKey[1]!) / Math.hypot(toKey[0]!, toKey[1]!)
    expect(cosKey).toBeGreaterThan(Math.cos(Math.PI / 3))
    // and out toward the hatch and the Tern: along dock 3's outward axis
    const th = EXTERIOR.docks[2]!
    expect(heading[0] * Math.sin(th) + heading[2] * Math.cos(th)).toBeGreaterThan(0.5)
  })

  it('his body stands there: 1 s with no keys, it stays put on the floor', async () => {
    const { feet, heading } = dock3Spawn()
    const physics = await StationPhysics.create(WALK_BOXES)
    const him = new StationWalker(physics, WALK_BOXES)
    him.placeAt({ x: feet[0], y: feet[1], z: feet[2] }, { x: heading[0], y: heading[1], z: heading[2] })
    for (let i = 0; i < 60; i++) him.step(DT, { forward: 0, right: 0, jump: false, boost: 1 })
    const moved = Math.hypot(him.position.x - feet[0], him.position.z - feet[2])
    console.info(`[dock 3 spawn] after 1 s: moved ${(moved * 1000).toFixed(1)} mm, feet y ${him.feetY.toFixed(3)} (floor ${PASSAGE.floorY.toFixed(3)}), grounded ${him.grounded}`)
    expect(him.grounded).toBe(true)
    expect(moved).toBeLessThan(0.05)
    expect(Math.abs(him.feetY - PASSAGE.floorY)).toBeLessThan(0.1)
    him.dispose()
    physics.dispose()
  }, 30_000)

  it('the station layer starts him where it is told (Free roam passes this), by the lift when told nothing (the Mozart runs)', async () => {
    const at = (l: StationLayer) => [l.walker.position.x, l.walker.feetY, l.walker.position.z]
    const told = await StationLayer.create({ spawn: dock3Spawn() })
    const dflt = await StationLayer.create()
    const [x, , z] = at(told)
    const [dx, , dz] = at(dflt)
    console.info(`[dock 3 spawn] layer told: ${plan(at(told)).toFixed(2)} m from the key; told nothing: ${plan(at(dflt)).toFixed(1)} m`)
    expect(Math.hypot(x! - dock3Spawn().feet[0], z! - dock3Spawn().feet[2])).toBeLessThan(1e-3)
    expect(Math.hypot(dx! - SECTOR_SPAWN.feet[0], dz! - SECTOR_SPAWN.feet[2])).toBeLessThan(1e-3) // KNOWN NEGATIVE: the default stays
    told.dispose()
    dflt.dispose()
  }, 60_000)

  it('Free roam (no autoStart) takes it; a Mozart run (autoStart) keeps the lift', () => {
    expect(spawnFor(false)).toEqual(dock3Spawn())
    expect(spawnFor(true)).toBeUndefined()
  })

  it('F there picks up the key with no step', () => {
    const { feet } = dock3Spawn()
    const save = new Save()
    const o = withTernKey(save, () => 0, opts({ x: feet[0], y: feet[1], z: feet[2] }))
    expect(o.point()?.id).toBe(TERN_KEY_POINT_ID)
    o.usePoint()
    expect(save.items().some((s) => s.item === TERN_KEY.id && s.where.holder === 'player')).toBe(true)
  })
})
