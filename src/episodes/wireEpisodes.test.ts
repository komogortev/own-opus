/**
 * Episodes wiring, headless (EPISODES §4f): the real EpisodeDirector (fake stage + roster) drives the real
 * narrative engine with the PLACEHOLDER sample pack; crowd stimuli come through a SimpleBus as the
 * StationCrowd would send them. Each check has a planted defect that must fail first.
 */
import { describe, expect, it } from 'vitest'
import { EpisodeDirector, createEventBus, type DirectorEvents } from '@/station/venueDirector'
import type { GateSetId } from '@/station/venueGates'
import { SimpleBus, type StimulusEvent } from '@/station/npc/stimuli'
import { ReactionEngine } from '@/narrative/engine/ReactionEngine'
import { NARRATIVE_EVENTS, type ChoicePresentedPayload } from '@/narrative/engine/types'
import { COUNTERS, counter, createState, npc, type Outcome } from '@/narrative/store'
import { SAMPLE_ENTRIES, SAMPLE_MOTIFS, SAMPLE_NPCS as N } from '@/narrative/content/samplePack'
import { EpisodeWiring, directorFlags, type DirectorBusLike } from './wireEpisodes'

interface RigOpts {
  /** Planted: the director bus the wiring hears drops these events. */
  drop?: (keyof DirectorEvents)[]
  /** Planted: the director does not read the narrative's flags. */
  noFlags?: boolean
}

function rig(o: RigOpts = {}) {
  const engine = new ReactionEngine({ state: createState({ mode: 'normal', substrate: 'clone' }), motifs: SAMPLE_MOTIFS })
  engine.registerAll(SAMPLE_ENTRIES)
  const bus = createEventBus<DirectorEvents>()
  const heard: DirectorBusLike = {
    on: (type, fn) => (o.drop?.includes(type) ? () => {} : bus.on(type, fn)),
  }
  const gates: GateSetId[] = []
  const director = new EpisodeDirector({
    stage: { applyGateSet: (s) => gates.push(s), setDressing: () => {} },
    roster: { spawn: () => {} },
    bus,
    ...(o.noFlags ? {} : { flags: directorFlags(engine) }),
  })
  const crowd = new SimpleBus<StimulusEvent>()
  const wiring = new EpisodeWiring({ engine, director, directorBus: heard, crowdBus: crowd })
  // Answer every tone choice with its first option (placeholder content; the stance is not under test here).
  engine.on(NARRATIVE_EVENTS.CHOICE_PRESENTED, (p) => {
    const c = p as ChoicePresentedPayload
    queueMicrotask(() => engine.emitStimulus({ type: 'choice_made', entityId: c.speakerId, payload: { choiceId: c.choiceId, option: 0 } }))
  })
  let t = 0
  const settle = () => { for (let i = 0; i < 10; i++) engine.tick(0.1) }
  /** The player stands near crowd body `npcId` for `seconds`, as the StationCrowd's emitter reports it. */
  const stay = async (npcId: string, seconds: number) => {
    crowd.emit({ type: 'proximity_enter', zoneId: `near:${npcId}`, npcId, t })
    settle()
    for (let s = 0; s < seconds; s++) { t += 1; wiring.update(t); settle() }
    await Promise.resolve()
    settle()
    crowd.emit({ type: 'proximity_exit', zoneId: `near:${npcId}`, npcId, t })
  }
  return { engine, director, wiring, gates, stay, settle }
}

/** Plays the director's slice with the sample thread's interactions, advancing each episode by hand. */
async function playSlice(r: ReturnType<typeof rig>) {
  const { director, wiring, stay, settle } = r
  // Cast four crowd bodies as the sample pack's characters.
  wiring.bind('npc-1', N.handler)
  wiring.bind('npc-2', N.archivist)
  wiring.bind('npc-3', N.pilot)
  wiring.bind('npc-4', N.critic)
  const played: string[] = []
  let residents = 0
  director.start()
  settle()
  while (!director.done) {
    const ep = director.current!.episode
    played.push(ep)
    if (ep === 'Resident') {
      residents++
      if (residents === 1) await stay('npc-2', 1)
      if (residents === 2) await stay('npc-1', 1)
      if (residents === 3) await stay('npc-2', 1)
    }
    if (ep === 'Zoo') await stay('npc-3', 25)
    if (ep === 'Reception') await stay('npc-4', 1)
    if (ep === 'Concert') r.wiring.resolveConcert() // the tape's end (N1)
    director.advance()
    settle()
  }
  return played
}

describe('episodes wiring: director → narrative', () => {
  it('plays the director slice to a declared outcome, the Zoo included (owner 2026-12-02)', async () => {
    const r = rig()
    const played = await playSlice(r)
    expect(played).toEqual(['Opening', 'Resident', 'Zoo', 'Resident', 'Reception', 'Resident', 'Concert'])
    expect(r.director.skipped).toEqual([])
    expect(r.engine.state.flags.intro_done).toBe(true)
    expect((r.engine.state.outcome as Outcome | null)?.verdict).toMatch(/^(confirm|defy)$/)
    // narrative index counts public visits: zoo = 1, reception = 2, concert = 3
    expect(r.wiring.log).toContain('visit_started episode {"type":"zoo","index":1}')
    expect(r.wiring.log).toContain('visit_started episode {"type":"reception","index":2}')
    expect(r.wiring.log).toContain('concert_started episode {"index":3}')
    expect(r.wiring.log).toContain('concert_resolve episode {"index":3}')
    // normal's countdown of two visits is spent by the zoo and the reception before the concert
    expect(counter(r.engine.state, COUNTERS.visitsLeft)).toBe(0)
  })

  it('N1: the Concert starts without a verdict; resolveConcert declares it once and returns it', async () => {
    const r = rig()
    r.director.start()
    r.settle()
    let atStart: unknown = 'unset'
    while (!r.director.done) {
      if (r.director.current!.episode === 'Concert') {
        atStart = r.engine.state.outcome
        const first = r.wiring.resolveConcert()
        expect(first).not.toBeNull()
        expect(r.wiring.resolveConcert()).toBe(first)
      }
      r.director.advance()
      r.settle()
    }
    expect(atStart).toBeNull()
    expect(r.engine.state.log.filter((l) => l.kind === 'concert')).toHaveLength(1)
  })

  it('planted: a wiring deaf to episode_ended never counts a visit down', async () => {
    const r = rig({ drop: ['episode_ended'] })
    await playSlice(r)
    expect(counter(r.engine.state, COUNTERS.visitsLeft)).toBe(2)
  })
})

describe('episodes wiring: crowd → narrative', () => {
  it('a cast body met near the player marks the character met; dwell carries the stay seconds', async () => {
    const r = rig()
    r.wiring.bind('npc-7', N.pilot)
    await r.stay('npc-7', 12)
    expect(npc(r.engine.state, N.pilot).met).toBe(true)
    expect(r.wiring.log.filter((l) => l.startsWith(`dwell ${N.pilot}`))).toEqual([
      `dwell ${N.pilot} {"seconds":5}`,
      `dwell ${N.pilot} {"seconds":10}`,
    ])
  })

  it('planted: an unbound body is not forwarded', async () => {
    const r = rig()
    await r.stay('npc-7', 12)
    expect(npc(r.engine.state, N.pilot).met).toBe(false)
    expect(r.wiring.log.some((l) => l.startsWith('proximity'))).toBe(false)
  })

  it('a static zone crossing (not near:<npc>) is not a character stimulus', () => {
    const r = rig()
    r.wiring.bind('npc-7', N.pilot)
    const crowd = (r.wiring as unknown as { o: { crowdBus: SimpleBus<StimulusEvent> } }).o.crowdBus
    crowd.emit({ type: 'proximity_enter', zoneId: 'atrium-hall', npcId: 'npc-7', t: 0 })
    expect(r.wiring.log.some((l) => l.startsWith('proximity'))).toBe(false)
  })
})

describe('episodes wiring: narrative → director (open_view)', () => {
  function openViewRig(noFlags: boolean) {
    const r = rig({ noFlags })
    r.engine.register('npc.test', 'proximity_enter', { id: 'test.open', conditions: [], reaction: { kind: 'open_view', viewId: 'obs-deck' } })
    r.wiring.bind('npc-9', 'npc.test')
    r.director.start()   // Opening: lab-only
    r.director.advance() // Resident: premises
    return r
  }

  it('the obs-deck view opening re-gates the current episode to premises+obs', async () => {
    const r = openViewRig(false)
    expect(r.director.current!.gateSet).toBe('premises')
    await r.stay('npc-9', 1)
    expect(r.director.current!.gateSet).toBe('premises+obs')
    expect(r.gates[r.gates.length - 1]).toBe('premises+obs')
  })

  it('planted: a director that does not read the narrative flags keeps the deck gated', async () => {
    const r = openViewRig(true)
    await r.stay('npc-9', 1)
    expect(r.director.current!.gateSet).toBe('premises')
  })
})
