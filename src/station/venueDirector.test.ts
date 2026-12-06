/**
 * EpisodeDirector, headless (EPISODES §4, §3e): the slice sequence over fakes of the stage, roster
 * and bus. Known positives first: a station that cannot host the concert must report it (and throw
 * when strict); a clock that has not run out must not end the episode.
 */
import { describe, expect, it } from 'vitest'
import { SECTOR_VOLUMES } from './venues'
import { EPISODE_DURATIONS_S, EpisodeDirector, OBS_FLAG, SLICE_SEQUENCE, createEventBus, type DirectorEvents, type DirectorOptions } from './venueDirector'
import { GATE_SETS, type GateSetId } from './venueGates'

function rig(opts: Partial<DirectorOptions> = {}) {
  const log: string[] = []
  const events: { type: keyof DirectorEvents; p: unknown }[] = []
  const bus = createEventBus<DirectorEvents>()
  for (const type of ['episode_started', 'episode_ended', 'episode_skipped', 'visit_started', 'visit_ended', 'concert_started'] as const) bus.on(type, (p) => events.push({ type, p }))
  const dressing: Record<string, string | null> = {}
  const gates: GateSetId[] = []
  const director = new EpisodeDirector({
    stage: { applyGateSet: (s) => gates.push(s), setDressing: (v, d) => (dressing[v] = d) },
    roster: { spawn: (v, n, o) => log.push(`spawn ${n} in ${v}${o?.visitors ? ' visitors' : ''}${o?.zones ? ' ' + o.zones.join('+') : ''}`), release: () => log.push('release') },
    bus,
    ...opts,
  })
  return { director, log, events, dressing, gates }
}

/** Ticks at 1 s until done (or `maxS`); records each episode with its gate set and dressings. */
function run(r: ReturnType<typeof rig>, maxS = 10_000) {
  const rows: string[] = []
  let last: number | null = null
  r.director.start()
  for (let s = 0; s < maxS && !r.director.done; s++) {
    const c = r.director.current!
    if (c.index !== last) {
      rows.push(`${c.index + 1} ${c.episode} → ${c.volume}${c.audience ? ' / ' + c.audience : ''} · gates ${c.gateSet} · hall ${r.dressing['atrium-hall']} · lab ${r.dressing['room-ne-a']} · ${c.headcount}`)
      last = c.index
    }
    r.director.tick(1)
  }
  return rows
}

describe('EpisodeDirector: unmet episodes', () => {
  it('KNOWN POSITIVE: a hall that cannot take the concert dressing → the concert is reported unmet and skipped; strict throws', () => {
    const vols = SECTOR_VOLUMES.map((v) => (v.id === 'atrium-hall' ? { ...v, dressings: v.dressings.filter((d) => d !== 'concert') } : v))
    const r = rig({ volumes: vols })
    expect(r.director.preflight().join('\n')).toMatch(/episode 7 \(Concert\) .*unmet .*'dressing concert'/)
    run(r)
    expect(r.director.skipped.map((s) => s.episode)).toEqual(['Concert'])
    expect(r.events.some((e) => e.type === 'concert_started')).toBe(false)
    const strict = rig({ volumes: vols, strict: true, sequence: ['Concert'] })
    expect(() => strict.director.start()).toThrow(/Concert.*dressing concert/)
  })

  it('KNOWN POSITIVE: a hall that cannot take the zoo walls → the Zoo is reported unmet, with a readable reason', () => {
    const vols = SECTOR_VOLUMES.map((v) => (v.id === 'atrium-hall' ? { ...v, dressings: v.dressings.filter((d) => d !== 'zoo') } : v))
    const report = rig({ volumes: vols }).director.preflight()
    expect(report).toHaveLength(1)
    expect(report[0]).toMatch(/^episode 3 \(Zoo\) cannot be hosted by this station: unmet .*'dressing zoo'/)
  })

  it('sector 1 as built (owner 2026-12-02 Zoo): every episode of the slice is hostable', () => {
    const report = rig().director.preflight()
    console.info('[director] preflight:', report.join(' | ') || 'all hostable')
    expect(report).toEqual([])
  })
})

describe('EpisodeDirector: the vertical slice', () => {
  it('KNOWN POSITIVE: one second short of the Opening’s clock the episode is still the Opening', () => {
    const r = rig()
    r.director.start()
    r.director.tick(EPISODE_DURATIONS_S.Opening - 1)
    expect(r.director.current?.episode).toBe('Opening')
    r.director.tick(1)
    expect(r.director.current?.episode).toBe('Resident')
  })

  it('Opening → Resident → Zoo → Resident → Reception → Resident → Concert, each on its clock, with gate sets, dressings, roster and events', () => {
    const r = rig()
    const rows = run(r)
    console.info('[director]\n  ' + rows.join('\n  '))
    expect(rows).toEqual([
      '1 Opening → room-ne-a · gates lab-only · hall street · lab lab · 3',
      '2 Resident → premises · gates premises · hall street · lab lab · 4',
      '3 Zoo → atrium-hall / obs-deck · gates visit+obs · hall zoo · lab lab · 36',
      '4 Resident → premises · gates premises · hall street · lab lab · 4',
      '5 Reception → atrium-hall · gates visit · hall reception · lab lab · 27',
      '6 Resident → premises · gates premises · hall street · lab lab · 4',
      '7 Concert → atrium-hall / atrium-hall · gates visit · hall concert · lab lab · 60',
    ])
    expect(r.director.done).toBe(true)
    const total = SLICE_SEQUENCE.reduce((s, e) => s + EPISODE_DURATIONS_S[e], 0)
    expect(r.director.t).toBe(total)
    const visits = r.events.filter((e) => e.type.startsWith('visit') || e.type === 'concert_started').map((e) => `${e.type}:${(e.p as { episode?: string }).episode ?? 'Concert'}`)
    expect(visits).toEqual([
      'visit_started:Zoo', 'visit_ended:Zoo',
      'visit_started:Reception', 'visit_ended:Reception',
      'visit_started:Concert', 'concert_started:Concert', 'visit_ended:Concert',
    ])
    expect(r.events.filter((e) => e.type === 'episode_skipped')).toHaveLength(0)
    expect(r.log.filter((l) => l.startsWith('spawn'))).toEqual([
      'spawn 3 in room-ne-a',
      'spawn 4 in premises',
      'spawn 36 in obs-deck visitors gallery',
      'spawn 4 in premises',
      'spawn 27 in atrium-hall visitors',
      'spawn 4 in premises',
      'spawn 60 in atrium-hall visitors floor',
    ])
  })

  it('obs_deck_open set mid-run: the next Resident uses "premises+obs"; advance() ends an episode early', () => {
    const flags = new Set<string>()
    const r = rig({ flags: () => flags })
    r.director.start()
    r.director.advance() // Opening ended early
    expect(r.director.current?.gateSet).toBe('premises')
    flags.add(OBS_FLAG)
    r.director.advance() // Resident → Zoo
    expect(r.director.current).toMatchObject({ index: 2, episode: 'Zoo', gateSet: 'visit+obs' })
    r.director.advance() // Zoo → Resident
    expect(r.director.current).toMatchObject({ index: 3, episode: 'Resident', gateSet: 'premises+obs' })
    expect(r.events.filter((e) => e.type === 'episode_ended').map((e) => (e.p as { reason: string }).reason)).toEqual(['advance', 'advance', 'advance'])
    expect(GATE_SETS['premises+obs']).not.toContain('obs-gate-east')
  })

  it('obs_deck_open mid-episode: the gate set stays until refreshGates() (known positive), then opens deck 3 at once', () => {
    const flags = new Set<string>()
    const r = rig({ flags: () => flags })
    r.director.start()
    r.director.advance() // Resident
    flags.add(OBS_FLAG)
    expect(r.gates[r.gates.length - 1]).toBe('premises')
    r.director.refreshGates()
    expect(r.gates[r.gates.length - 1]).toBe('premises+obs')
    expect(r.director.current?.gateSet).toBe('premises+obs')
  })
})

describe('EpisodeDirector: breaks between episodes (owner 2026-12-02)', () => {
  it('with breaks: an episode end opens every gate, spawns nobody, runs no clock; resume() starts the next', () => {
    const r = rig({ breaks: true })
    r.director.start()
    expect(r.director.current?.episode).toBe('Opening')
    r.director.complete()
    expect(r.director.current).toBeNull()
    expect(r.director.between?.after).toBe('Opening')
    expect(r.gates[r.gates.length - 1]).toBe('open')
    expect(GATE_SETS.open).toEqual([])
    expect(r.events.find((e) => e.type === 'episode_ended')?.p).toMatchObject({ episode: 'Opening', reason: 'goal' })
    const spawns = r.log.filter((l) => l.startsWith('spawn')).length
    r.director.tick(10_000)
    expect(r.director.between).not.toBeNull()
    expect(r.log.filter((l) => l.startsWith('spawn')).length).toBe(spawns)
    r.director.resume()
    expect(r.director.between).toBeNull()
    expect(r.director.current?.episode).toBe('Resident')
  })

  it('advance() in a break resumes; the last episode ends the sequence without a break', () => {
    const r = rig({ breaks: true, sequence: ['Opening', 'Resident'] })
    r.director.start()
    r.director.advance()
    expect(r.director.between).not.toBeNull()
    r.director.advance()
    expect(r.director.current?.episode).toBe('Resident')
    r.director.advance()
    expect(r.director.between).toBeNull()
    expect(r.director.done).toBe(true)
  })

  it('KNOWN NEGATIVE: without breaks an episode end starts the next at once', () => {
    const r = rig()
    r.director.start()
    r.director.complete()
    expect(r.director.between).toBeNull()
    expect(r.director.current?.episode).toBe('Resident')
  })
})

describe('EpisodeDirector.start(at)', () => {
  it('starts at the named episode; an episode outside the sequence throws', () => {
    const r = rig({ sequence: ['Opening', 'Zoo', 'Reception'] })
    r.director.start('Zoo')
    expect(r.director.current?.episode).toBe('Zoo')
    expect(() => rig({ sequence: ['Opening'] }).director.start('Zoo')).toThrow(/not in the sequence/)
  })
})

describe('EpisodeDirector: the last episode keeps its people (Concert scene pass, 2026-12-03)', () => {
  it('every episode but the last releases its roster; the Concert public stays behind the end card', () => {
    const r = rig({ sequence: ['Zoo', 'Concert'] })
    r.director.start()
    r.director.complete()
    expect(r.log.filter((l) => l === 'release')).toHaveLength(1) // known positive: the Zoo released its public
    expect(r.director.current?.episode).toBe('Concert')
    r.director.complete()
    expect(r.director.done).toBe(true)
    expect(r.log.filter((l) => l === 'release')).toHaveLength(1) // the Concert did not
  })
})

describe('EpisodeDirector: the end of the sequence (R3 fix 2)', () => {
  it('"Keep walking" after the end card: every gate opens when the last episode ends (deck 3 was left shut)', () => {
    const r = rig({ flags: () => new Set<string>(), breaks: true })
    r.director.start('Concert')
    expect(r.gates[r.gates.length - 1]).not.toBe('open') // the Concert's own set: the obs gates shut
    r.director.complete()
    expect(r.director.done).toBe(true)
    expect(r.gates[r.gates.length - 1]).toBe('open')
    expect(r.dressing['atrium-hall']).toBe('concert') // the public stays seated behind the card
  })
})

describe('EpisodeDirector.lose (deny slice 1, Q65)', () => {
  it('ends the current episode as lost: no break, no later episode, the sequence is done', () => {
    const r = rig({ breaks: true })
    r.director.start()
    r.director.lose()
    expect(r.events.find((e) => e.type === 'episode_ended')?.p).toMatchObject({ episode: 'Opening', reason: 'lost' })
    expect(r.director.between).toBeNull()
    expect(r.director.current).toBeNull()
    expect(r.director.done).toBe(true)
    expect(r.events.filter((e) => e.type === 'episode_started')).toHaveLength(1)
    r.director.resume() // nothing to resume
    expect(r.director.current).toBeNull()
  })
  it('KNOWN NEGATIVE: complete() instead opens the break (what lose() must not do)', () => {
    const r = rig({ breaks: true })
    r.director.start()
    r.director.complete()
    expect(r.director.done).toBe(false)
    expect(r.director.between?.after).toBe('Opening')
  })
  it('Q131: lost in the break after the Opening (her check in the first roam): the break closes, nothing starts, the sequence is done', () => {
    const r = rig({ breaks: true })
    r.director.start()
    r.director.complete()
    expect(r.director.between?.after).toBe('Opening') // in the break: before Q131, lose() did nothing here
    r.director.lose()
    expect(r.director.between).toBeNull()
    expect(r.director.current).toBeNull()
    expect(r.director.done).toBe(true)
    expect(r.events.filter((e) => e.type === 'episode_started')).toHaveLength(1)
  })
})
