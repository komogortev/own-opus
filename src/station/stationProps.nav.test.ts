/**
 * The station props on the crowd's grid (INBOX d27b5f90): they collide, so the cells under them must be closed or a
 * body sent past one wedges against it and ends `lost`. Known positives: the same grid and the same walk without
 * `closePropCells`.
 */
import { Scene, Texture } from 'three'
import { afterEach, describe, expect, it } from 'vitest'
import { StationLayer } from './StationLayer'
import { StationPhysics } from './StationPhysics'
import { VenueColliders } from './venueGates'
import { StationCrowd } from './npc/crowd'
import { NavGrid } from './npc/navGrid'
import { SECTOR_BOXES, deckAt, deckFloorY } from './sectorLayout'
import { SECTOR_VOLUMES } from './venues'
import { STATION_PROP_PLACEMENTS, closePropCells, mountStationProps } from './stationProps'

const DT = 1 / 60
const at = (id: string) => STATION_PROP_PLACEMENTS.find((p) => p.id === id)!.at
const openAt = (nav: NavGrid, [x, y, z]: readonly number[]) => {
  const g = nav.decks[deckAt(y!)]!
  return g.open[nav.cellOf(g, x!, z!)] === 1
}

let dispose: (() => void) | undefined
afterEach(() => {
  dispose?.()
  dispose = undefined
})

async function props(seed = 7) {
  const physics = await StationPhysics.create(SECTOR_BOXES)
  const colliders = new VenueColliders(physics)
  const world = mountStationProps(new Scene(), colliders, new Texture())
  const crowd = new StationCrowd(physics, { seed })
  dispose = () => {
    crowd.dispose()
    world.dispose()
    physics.dispose()
  }
  return { world, crowd }
}

describe('station props on the NPC grid', () => {
  it.each(['prop:cargo-dock', 'prop:guard-post'])('%s: open without the block (known positive), closed with it', async (id) => {
    const t = await props()
    expect(openAt(t.crowd.nav, at(id))).toBe(true)
    closePropCells(t.crowd.nav, t.world)
    expect(openAt(t.crowd.nav, at(id))).toBe(false)
  })

  it('the station itself is built with them closed, but for the dock door: a doorway since 2026-12-07 (its frame has no collider; the sliding door `dock` runs in the gap)', async () => {
    const layer = await StationLayer.create()
    dispose = () => layer.dispose()
    for (const p of STATION_PROP_PLACEMENTS) expect(openAt(layer.crowd.nav, p.at), p.id).toBe(p.id === 'prop:dock-door')
  })

  it('the guard post’s overhanging roof closes nothing: the cell 1.3 m south of its centre stays open', async () => {
    const t = await props()
    closePropCells(t.crowd.nav, t.world)
    const [x, y, z] = at('prop:guard-post')
    expect(openAt(t.crowd.nav, [x, y, z - 1.3])).toBe(true)
  })

  it.each([false, true])('forty leavers in the spawn room (on the grid: %s): some wedge against the cargo stack only without it', async (onNav) => {
    const t = await props(1)
    if (onNav) closePropCells(t.crowd.nav, t.world)
    const leavers = t.crowd.arrivals(40, [{ leave: true }])
    expect(leavers).toHaveLength(40)
    for (let i = 0; i < 60 / DT; i++) t.crowd.step(DT)
    const stayed = leavers.filter((p) => p.state !== 'gone')
    if (onNav) expect(stayed.map((p) => `${p.state} ${p.feet}`)).toEqual([])
    else {
      const [x, , z] = at('prop:cargo-dock')
      expect(stayed.length).toBeGreaterThan(0)
      for (const p of stayed) {
        expect(p.state).toBe('lost')
        expect(Math.hypot(p.feet[0] - x, p.feet[2] - z)).toBeLessThan(2)
      }
    }
  }, 60_000)

  it.each([false, true])('a body walking across the guard post (on the grid: %s) arrives only if the grid knows the post', async (onNav) => {
    const t = await props()
    if (onNav) closePropCells(t.crowd.nav, t.world)
    const [x, , z] = at('prop:guard-post')
    const y = deckFloorY(1)
    const to: [number, number, number] = [x + 4, y, z]
    const p = t.crowd.spawn('guard', [x - 3.5, y, z], [{ volume: 'common-floor', at: to, dwell: [600, 600] }])
    for (let i = 0; i < 40 / DT; i++) t.crowd.step(DT)
    const gap = Math.hypot(p.feet[0] - to[0], p.feet[2] - to[2])
    if (onNav) {
      expect(p.state).toBe('dwell')
      expect(gap).toBeLessThan(1)
    } else expect(p.state).toBe('lost')
  }, 60_000)
})
