/**
 * The crowd-backed roster (EPISODES §4f), over a fake crowd. Found in the browser 2026-12-02: the opening's
 * bodies landed on the deck 2 street instead of the lab; this pins where each kind of volume spawns.
 */
import { describe, expect, it } from 'vitest'
import type { ArchetypeId } from '@/station/npc/archetypes'
import { crowdRoster, PREMISES_FLOOR, type CrowdLike } from './crowdRoster'

function fake() {
  const calls: { volume: string; n: number; mix?: Partial<Record<ArchetypeId, number>>; zones?: string[]; access?: readonly string[] }[] = []
  let next = 1
  const crowd: CrowdLike = {
    spawnCrowd: (volume, [n], o) => {
      calls.push({ volume, n, mix: o?.mix, zones: o?.zones, access: o?.access })
      return Array.from({ length: n }, () => ({ id: `npc-${next++}` }))
    },
    clear: () => calls.push({ volume: 'CLEAR', n: 0 }),
  }
  const cast = new Map<string, string>()
  const wiring = { cast, bind: (id: string, c: string) => void cast.set(id, c) }
  const roster = crowdRoster(crowd, wiring as never, { residents: ['h', 'a'], visitors: ['c'] })
  return { calls, cast, roster }
}

describe('crowd roster', () => {
  it('opening: a private volume (the lab) spawns residents IN that volume', () => {
    const f = fake()
    f.roster.spawn('room-ne-a', 3)
    expect(f.calls[0]).toEqual({ volume: 'room-ne-a', n: 3, mix: { resident: 1 } })
    expect([...f.cast.values()]).toEqual(['h', 'a'])
  })

  it("resident: 'premises' spawns residents on the deck 2 street", () => {
    const f = fake()
    f.roster.spawn('premises', 4)
    expect(f.calls[0]).toEqual({ volume: PREMISES_FLOOR, n: 4, mix: { resident: 1 } })
  })

  it('visit: a public volume spawns visitors there; the first plays the visiting character; release clears the cast', () => {
    const f = fake()
    f.roster.spawn('atrium-hall', 20)
    expect(f.calls[0]).toEqual({ volume: 'atrium-hall', n: 20, mix: { visitor: 1 } })
    expect([...f.cast.entries()]).toEqual([['npc-1', 'c']])
    f.roster.release!()
    expect(f.cast.size).toBe(0)
  })

  it('KNOWN POSITIVE: without the director saying "visitors", the top floor (private) would get residents', () => {
    const f = fake()
    f.roster.spawn('obs-deck', 5)
    expect(f.calls[0].mix).toEqual({ resident: 1 })
  })

  it('zoo: visitors on the top floor gallery, let in for this visit; the hall needs no extra access', () => {
    const f = fake()
    f.roster.spawn('obs-deck', 36, { visitors: true, zones: ['gallery'] })
    expect(f.calls[0]).toEqual({ volume: 'obs-deck', n: 36, mix: { visitor: 1 }, zones: ['gallery'], access: ['obs-deck'] })
    f.roster.spawn('atrium-hall', 60, { visitors: true, zones: ['floor'] })
    expect(f.calls[1]).toEqual({ volume: 'atrium-hall', n: 60, mix: { visitor: 1 }, zones: ['floor'] })
  })
})
