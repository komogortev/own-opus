/**
 * Venue layer, first build: the story's places and the vertical slice's episodes (SCENARIO §4b,
 * docs/scenario-2 89a2d0e) matched to sector 1's logical volumes, plus the two layout constraints
 * the story protects. Each check runs a known positive (a planted defect it must catch) first.
 */
import { describe, expect, it } from 'vitest'
import { StationPhysics } from './StationPhysics'
import { CONNECTIONS, SECTOR, SECTOR_BOXES, type SectorBox } from './sectorLayout'
import { PAVILIONS, insidePavilion } from './pavilions'
import { galleryEyes, hallFloorTargets, sightline, viewFrom } from './sightline'
import {
  SECTOR_GATES,
  SECTOR_PORTALS,
  SECTOR_VOLUMES,
  SLICE_EPISODES,
  STORY_PLACES,
  capacity,
  matchEpisode,
  matchPlace,
  PUBLIC_ARRIVAL,
  publicReach,
  windowed,
  type LogicalVolume,
} from './venues'

const vol = (id: string) => SECTOR_VOLUMES.find((v) => v.id === id)!
const place = (id: string) => STORY_PLACES.find((p) => p.id === id)!
const episode = (id: string) => SLICE_EPISODES.find((e) => e.id === id)!

describe('constraint: the quarters have a window', () => {
  it('KNOWN POSITIVE: the same room pulled 20 m in from the hull has no window (past the glass view across the corridor), and the quarters go unmet', () => {
    const inner: LogicalVolume = { ...vol('room-nw-a'), zones: [{ x0: -24, x1: -14, z0: 22, z1: 30 }] }
    expect(windowed(inner)).toBe(false)
    const vols = SECTOR_VOLUMES.map((v) => (v.id === 'room-nw-a' ? inner : v))
    const m = matchPlace(place('quarters'), vols)
    expect('unmet' in m && m.unmet).toContain('window')
  })

  it('the open floors run on over the skirts to the round hull (toHull: the window ring is theirs) and have the window', () => {
    for (const id of ['common-floor', 'street-d2', 'obs-deck']) {
      expect(vol(id).toHull, id).toBe(true)
      expect(windowed(vol(id)), id).toBe(true)
    }
  })

  it('the round hull (2026-12-05) leaves the window of every volume as the square hull had it: the window edge is the edge of the square slab', () => {
    // the set before the round hull (commit 02a0d88's square-hull rule), pinned
    const before = ['common-floor', 'street-d2', 'obs-deck', 'terrace-bar', 'obs-room', 'roof-garden', 'room-nw-a', 'his-shower', 'lodging-1', 'lodging-2', 'lodging-3', 'lodging-4', 'lodging-5', 'lodging-6', 'lodging-7', 'room-ne-a', 'room-ne-b', 'infirmary', 'library', 'room-se-b', 'server-room', 'office-3', 'canteen', 'lobby', 'guard-lockers', 'cinema', 'bar', 'obs-lounge', 'lounge-w', 'lounge-e']
    // Q126: deck 1's square is ±50 like decks 2–3, so six more deck 1 rooms stand within reach of its edge (the window ring)
    before.push('quiet-room', 'music-room', 'life-support', 'reception-seating', 'minibar', 'gift-shop')
    const order = SECTOR_VOLUMES.map((v) => v.id)
    before.sort((a, b) => order.indexOf(a) - order.indexOf(b))
    expect(SECTOR_VOLUMES.filter((v) => windowed(v)).map((v) => v.id)).toEqual(before)
  })

  it('every story place maps to a volume of sector 1; the quarters (room-nw-a) reach the hull window band', () => {
    const rows = STORY_PLACES.map((p) => ({ place: p.id, ...matchPlace(p, SECTOR_VOLUMES) }))
    console.info('[places]', rows.map((r) => `${r.place} → ${'volume' in r ? r.volume + (r.notes.length ? ` (${r.notes.join('; ')})` : '') : 'UNMET ' + r.unmet.join(', ')}`).join(' · '))
    const by = Object.fromEntries(rows.map((r) => [r.place, 'volume' in r ? r.volume : null]))
    expect(by).toEqual({ lab: 'room-ne-a', quarters: 'room-nw-a', archive: 'room-se-a', 'common floor': 'street-d2', 'observation deck': 'obs-deck' })
    // Layout v2: the base floor is public space; his and the residents' common floor is the deck 2 street (proposal).
    // v3.2: his glass pavilion sees the window band across the corridor (`WINDOW_VIEW_M`).
    expect(windowed(vol('room-nw-a'))).toBe(true)
    expect(windowed(vol('spawn-room'))).toBe(false)
  })
})

describe('constraint: the gate is seen from the common floor', () => {
  it('KNOWN POSITIVE: from the deck 2 office (archive) room the main gate is never in sight', async () => {
    const physics = await StationPhysics.create(SECTOR_BOXES)
    const gate = SECTOR_GATES.find((g) => g.id === 'main-gate')!
    const r = sightline(physics, vol('room-se-a'), gate.at, 2) // 2 m lattice: the v3.2 archive is a 141 m² pavilion
    console.info('[sightline known positive] archive → main gate', JSON.stringify(r))
    expect(r.points).toBeGreaterThan(10)
    expect(r.seeing).toBe(0)
    physics.dispose()
  })

  it('the main gate from the common floor, re-measured on v3.2 (eye 1.7 m, 4 m lattice): figure and outliers recorded, no threshold until the owner sets one', async () => {
    const physics = await StationPhysics.create(SECTOR_BOXES)
    const gate = SECTOR_GATES.find((g) => g.id === 'main-gate')!
    const r = sightline(physics, vol('common-floor'), gate.at)
    // Which pavilion (or other structure) stopped each missed ray: the outliers, grouped.
    const by = new Map<string, number>()
    for (const m of r.misses) {
      const p = PAVILIONS.find((q) => q.deck === 1 && insidePavilion(q, m.hit[0], m.hit[2], 0.4))
      const st = CONNECTIONS.find((c) => c.deck === 1 && m.hit[0] >= c.x0 - 0.3 && m.hit[0] <= c.x1 + 0.3 && m.hit[2] >= c.z0 - 0.6 && m.hit[2] <= c.z1 + 0.3)
      const k = p ? p.id : st ? st.id : m.hit[1] > 11.4 ? 'deck 2 slab edge' : `other at ${m.hit[0].toFixed(0)},${m.hit[2].toFixed(0)}`
      by.set(k, (by.get(k) ?? 0) + 1)
    }
    const outliers = [...by].sort((a, b) => b[1] - a[1])
    console.info('[sightline v3.2] common floor → main gate', JSON.stringify({ points: r.points, seeing: r.seeing, fraction: +r.fraction.toFixed(3), nearestM: r.nearestM }), 'blocked by', JSON.stringify(outliers))
    expect(r.points).toBeGreaterThan(500)
    expect(r.seeing + r.misses.length).toBe(r.points)
    physics.dispose()
  })
})

describe('episode matcher, vertical slice', () => {
  it('KNOWN POSITIVE: with the atrium hall removed the concert is unmet and says why', () => {
    const m = matchEpisode(episode('Concert'), SECTOR_VOLUMES.filter((v) => v.id !== 'atrium-hall'))
    expect('unmet' in m).toBe(true)
    if ('unmet' in m) expect(m.unmet).toEqual(expect.arrayContaining(['stage', 'dressing concert']))
  })

  it('Opening, Resident, Reception and Concert map; one hall hosts both public episodes', () => {
    const rows = SLICE_EPISODES.map((e) => ({ episode: e.id, ...matchEpisode(e, SECTOR_VOLUMES, { lastVolume: 'atrium-hall' }) }))
    console.info('[episodes]\n' + rows.map((r) => `  ${r.episode.padEnd(9)} → ${'volume' in r ? r.volume + (r.audience ? ` (audience: ${r.audience})` : '') + (r.notes.length ? ` · ${r.notes.join('; ')}` : '') : 'UNMET: ' + r.unmet.join(' | ')}`).join('\n'))
    const by = Object.fromEntries(rows.map((r) => [r.episode, 'volume' in r ? r.volume : null]))
    expect(by.Opening).toBe('room-ne-a')
    expect(by.Resident).toBe('premises')
    expect(by.Reception).toBe('atrium-hall')
    expect(by.Concert).toBe('atrium-hall')
    expect(capacity(vol('atrium-hall'))).toBeGreaterThanOrEqual(80)
  })

  it('KNOWN POSITIVE: without the lift (spawn room → lobby) the public reaches nothing and the reception is unmet', () => {
    const portals = SECTOR_PORTALS.filter((p) => p.gate !== 'dock-gate')
    expect([...publicReach(PUBLIC_ARRIVAL, new Set(), SECTOR_VOLUMES, portals)]).toEqual(['spawn-room'])
  })

  it('visitors go spawn room → lift → reception → main door → base floor (+ its amenities) → stairs → deck 2 street; never a room or the top floor', () => {
    const all = publicReach(PUBLIC_ARRIVAL, new Set(), SECTOR_VOLUMES)
    // v3.2 `[proposal]`: the deck 1 amenities are shared (public on visits); which ones Zoo visitors may enter is open with the owner.
    expect([...all].sort()).toEqual(
      ['atrium-hall', 'bar', 'cinema', 'common-floor', 'gift-shop', 'lobby', 'lounge-e', 'lounge-w', 'minibar', 'obs-lounge', 'quiet-room', 'reception-seating', 'spawn-room', 'street-d2', 'wc-e-1', 'wc-w-1'],
    )
    expect([...all].every((id) => SECTOR_VOLUMES.find((v) => v.id === id)!.deck <= 1 || id === 'street-d2')).toBe(true)
    expect(SECTOR_PORTALS.filter((p) => p.gate === 'main-gate').map((p) => [p.a, p.b])).toEqual([['lobby', 'common-floor']])
  })

  it('KNOWN POSITIVE (the walls carry it): as a plain barrier the zoo is unmet, the public reaches deck 2 only through his floor', () => {
    const m = matchEpisode({ ...episode('Zoo'), separation: 'barrier' }, SECTOR_VOLUMES)
    expect('unmet' in m && m.unmet.join(' ')).toMatch(/without crossing his floor/)
  })

  it('KNOWN POSITIVE (the top floor is opened, not found): without publicOpens the audience falls to the deck 2 street', () => {
    const { publicOpens: _drop, ...rest } = episode('Zoo')
    expect(matchEpisode(rest, SECTOR_VOLUMES)).toMatchObject({ volume: 'atrium-hall', audience: 'street-d2' })
  })

  it('Zoo (owner 2026-12-02): walled in on the hall, watched from the top floor, which the public reaches for this visit only', () => {
    const m = matchEpisode(episode('Zoo'), SECTOR_VOLUMES)
    console.info('[zoo]', JSON.stringify(m))
    expect(m).toEqual({ volume: 'atrium-hall', audience: 'obs-deck', notes: [] })
    expect(publicReach(PUBLIC_ARRIVAL, new Set(), SECTOR_VOLUMES).has('obs-deck')).toBe(false)
    expect(publicReach(PUBLIC_ARRIVAL, new Set(), SECTOR_VOLUMES, SECTOR_PORTALS, new Set(['obs-deck'])).has('obs-deck')).toBe(true)
  })
})

/** Deck 3 atrium screen boxes (the zoo barrier: glass, 2.4 m, at |x| or |z| = atrium edge). */
// Interior round 2: the public elevator's glass over its deck 3 door also stands at |x| = 12, but at z −26: a screen
// side is also within the atrium's span along its length.
const isScreen = (b: SectorBox) =>
  b.kind === 'glass' && b.collide && b.center[1] > 18 && b.half[1] < 1.5 && Math.max(Math.abs(b.center[0]), Math.abs(b.center[2])) < SECTOR.atriumHalf + 0.2 && (Math.abs(Math.abs(b.center[0]) - SECTOR.atriumHalf) < 0.1 || Math.abs(Math.abs(b.center[2]) - SECTOR.atriumHalf) < 0.1)

describe('the zoo view: from the deck 3 gallery a standing visitor sees him on the deck 1 hall floor', () => {
  it('KNOWN POSITIVE: an opaque screen of the same height hides the whole hall floor', async () => {
    expect(SECTOR_BOXES.filter(isScreen)).toHaveLength(4)
    const physics = await StationPhysics.create(SECTOR_BOXES.map((b) => (isScreen(b) ? { ...b, kind: 'wall' as const } : b)))
    const r = viewFrom(physics, galleryEyes(0.4), hallFloorTargets())
    console.info('[zoo view known positive] opaque screen', JSON.stringify(r))
    expect(r.union).toBe(0)
    physics.dispose()
  })

  it('at the screen (eye 1.7 m, 0.4 m back) each visitor sees most of the floor under the atrium; every point is seen', async () => {
    const physics = await StationPhysics.create(SECTOR_BOXES)
    const rows = [0.4, 1, 1.5, 2.5].map((back) => ({ back, ...viewFrom(physics, galleryEyes(back), hallFloorTargets()) }))
    console.info('[zoo view]' + String.fromCharCode(10) + rows.map((r) => `  ${r.back} m back: ${r.eyes} eyes × ${r.targets} floor points, mean ${(r.meanFraction * 100).toFixed(1)} %, worst eye ${(r.minFraction * 100).toFixed(1)} %, seen by someone ${(r.union * 100).toFixed(1)} %`).join(String.fromCharCode(10)))
    expect(rows[0].minFraction).toBeGreaterThan(0.8)
    expect(rows[0].union).toBe(1)
    expect(rows[1].union).toBe(1)
    physics.dispose()
  })
})
