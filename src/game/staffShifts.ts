/**
 * Who is on board by the clock (M4.4, moved out of `StationModule`). Owner 2026-12-02: he is the only permanent
 * inhabitant; everyone else comes in shifts. The personnel by day, and one of them overnight in turn; guards on three
 * shifts whose pairs rotate daily; a barista on day and night shifts. At a boundary the outgoing walk out and leave by
 * the lift while the incoming arrive by it; after a time skip (meditation, sleep) everyone is simply where they should be.
 */
import { BARISTAS, CAFE_SPOT, CREW, CREW_IDS, crewPresent, postAccess, GUARD_PAIRS, PATROLS, PERSONNEL, PERSONNEL_ACCESS, PERSONNEL_IDS, baristaOn, guardsOn, nightOf, overnight, placements, staffPresent, type CrewId, type Phase, type PersonnelId } from '@/episodes/personnel'
import { genericCast, NAMED_CAST } from '@/characters/cast'
import type { StationCrowd } from '@/station/npc/crowd'
import type { NpcPawn } from '@/station/npc/NpcPawn'
import type { StoryLog } from './storyLog'

/** The part of the crowd the shifts use. */
export type ShiftCrowd = Pick<StationCrowd, 'pawns' | 'spawn' | 'spawnCrowd' | 'remove'>

export interface StaffShiftsOptions {
  crowd: ShiftCrowd
  clock: { readonly minutes: number }
  story: StoryLog
  /** Runs before the personnel are placed (today: the worn dressings close their cells on the NPC grid; E4 takes it). */
  beforePlace(): void
  /** A personnel member's body has a cast entry: the episode wiring hears them by it. */
  bindCast(npcId: string, cast: string): void
  /** The personnel on board changed: open roam-talk questions go back and the phase's lines are dealt again. */
  onPersonnelChange(): void
}

export class StaffShifts {
  /** The named personnel's bodies and the guards on shift, by name. */
  readonly staff = new Map<PersonnelId, NpcPawn>()
  readonly guards = new Map<string, NpcPawn>()
  /** The barista on shift at his café (the minibar, O75 O76). */
  barista?: { name: string; body: NpcPawn }
  /** The crew on board (O73 O76 O78): the receptionist, the mechanic, the gift shop clerk. */
  readonly crew = new Map<CrewId, NpcPawn>()
  /** The phase the personnel are placed for. */
  phase: Phase = 'Opening'
  /** The guard shift on duty, `id:names` ('' before the first). */
  shiftId = ''
  /** The clock jumped (meditation, sleep): the next update changes shifts at once instead of walking it. */
  private jumped = true

  constructor(private readonly o: StaffShiftsOptions) {}

  /** The post a body holds, for its talk: the barista, or a crew member by id; undefined for anyone else. */
  postOf(npcId: string): 'barista' | CrewId | undefined {
    if (this.barista?.body.id === npcId) return 'barista'
    for (const [id, b] of this.crew) if (b.id === npcId) return id
    return undefined
  }

  /** The clock was skipped forward (meditation, sleep). */
  markJumped(): void {
    this.jumped = true
  }

  /**
   * The personnel per phase (owner 2026-12-02). `mode`: 'instant' after a time skip (they are simply where the phase
   * wants them), 'walk' to new spots, 'arrive' by the lift at the start of their day. Returns the phase's placements.
   */
  place(phase: Phase, mode: 'instant' | 'walk' | 'arrive'): ReturnType<typeof placements> {
    const { crowd } = this.o
    this.o.beforePlace()
    this.phase = phase
    const pl = placements(phase)
    for (const id of PERSONNEL_IDS) {
      if (!staffPresent(id, this.o.clock.minutes)) continue // not on board now (he is the only one living here)
      const where = pl[id]
      const plan = where.stay ? [] : (where.round ?? [{ volume: where.volume, at: where.at, dwell: [1e6, 1e6] as [number, number], face: where.face, seated: where.seated }])
      let body = this.staff.get(id)
      if (body && !crowd.pawns.includes(body)) body = undefined
      if (mode === 'arrive' && !body && !where.stay) {
        body = crowd.spawnCrowd('spawn-room', [1, 1], { mix: { staff: 1 }, zones: ['floor'], schedule: () => plan, loop: !!where.round })[0]
        if (!body) continue
        for (const v of PERSONNEL_ACCESS) (body.access as Set<string>).add(v)
        body.dress(NAMED_CAST[id])
        this.staff.set(id, body)
      } else if (mode === 'instant' || !body || where.stay) {
        if (body) crowd.remove(body)
        body = crowd.spawn('staff', where.at, plan, !!where.round)
        for (const v of PERSONNEL_ACCESS) (body.access as Set<string>).add(v)
        body.dress(NAMED_CAST[id])
        if (where.stay && where.face) body.face(...where.face)
        this.staff.set(id, body)
      } else body.reschedule(plan, !!where.round)
      const cast = PERSONNEL[id].cast
      if (cast) this.o.bindCast(body.id, cast)
    }
    return pl
  }

  /** One fixed step: brings people in and sends them home when the clock crosses a shift boundary. */
  update(): void {
    const { crowd, clock, story } = this.o
    const now = clock.minutes
    const jumped = this.jumped
    this.jumped = false
    // After a time skip, anyone still on the way home has gone (2026-12-02: 8 staff after a sleep).
    if (jumped) {
      const keep = new Set([...this.staff.values(), ...this.guards.values(), ...this.crew.values(), ...(this.barista ? [this.barista.body] : [])])
      for (const b of [...crowd.pawns]) if (b.archetype.id !== 'visitor' && !keep.has(b)) crowd.remove(b)
    }
    const sendHome = (b: NpcPawn) => (jumped ? crowd.remove(b) : b.reschedule([{ leave: true }]))

    // Personnel, one by one.
    let changed = false
    for (const id of PERSONNEL_IDS) {
      const want = staffPresent(id, now)
      const body = this.staff.get(id)
      if (!want && body) {
        sendHome(body)
        this.staff.delete(id)
        changed = true
      } else if (want && !body) changed = true
    }
    if (changed) {
      const missing = PERSONNEL_IDS.filter((id) => staffPresent(id, now) && !this.staff.has(id))
      if (missing.length) this.place(this.phase, jumped ? 'instant' : 'arrive')
      this.o.onPersonnelChange() // the current phase's lines, with whoever is on board now
      const n = nightOf(now)
      story.say(n === null ? 'the personnel are in for the day' : `the personnel go home; ${PERSONNEL[overnight(n)].title} stays overnight`)
    }

    // Guards.
    const g = guardsOn(now)
    const key = `${g.id}:${g.guards.join(',')}`
    if (key !== this.shiftId) {
      this.shiftId = key
      for (const [name, body] of this.guards) {
        sendHome(body)
        this.guards.delete(name)
      }
      g.guards.forEach((name, i) => {
        const patrol = PATROLS[i % PATROLS.length]
        const body = jumped
          ? crowd.spawn('guard', patrol[0] && 'at' in patrol[0] ? patrol[0].at! : [0, 6, -46], patrol, true)
          : crowd.spawnCrowd('spawn-room', [1, 1], { mix: { guard: 1 }, zones: ['floor'], schedule: () => patrol, loop: true })[0]
        body?.dress(genericCast('guard', GUARD_PAIRS.flat().indexOf(name as never)))
        if (body) this.guards.set(name, body)
      })
      story.say(jumped ? `${g.id} shift on duty: ${g.guards.join(', ')}` : `shift change: ${g.guards.join(', ')} come on, the others go home`)
    }

    // The barista.
    const bn = baristaOn(now)
    if (this.barista?.name !== bn) {
      if (this.barista) sendHome(this.barista.body)
      const plan = [{ volume: CAFE_SPOT.volume, at: CAFE_SPOT.at, dwell: [1e6, 1e6] as [number, number], face: CAFE_SPOT.face }]
      const body = jumped
        ? crowd.spawn('resident', CAFE_SPOT.at, plan, false)
        : crowd.spawnCrowd('spawn-room', [1, 1], { mix: { resident: 1 }, zones: ['floor'], schedule: () => plan, loop: false })[0]
      for (const v of postAccess(CAFE_SPOT)) (body?.access as Set<string> | undefined)?.add(v)
      body?.dress(genericCast('barista', BARISTAS.indexOf(bn)))
      this.barista = body ? { name: bn, body } : undefined
    }

    // The crew: the day ones come and go with the personnel's hours; the mechanic lives on board.
    for (const id of CREW_IDS) {
      const want = crewPresent(id, now)
      let body = this.crew.get(id)
      if (body && !crowd.pawns.includes(body)) {
        this.crew.delete(id)
        body = undefined
      }
      if (!want && body) {
        sendHome(body)
        this.crew.delete(id)
      } else if (want && !body) {
        const post = CREW[id].post()
        const plan = [{ volume: post.volume, at: post.at, dwell: [1e6, 1e6] as [number, number], face: post.face }]
        const b = jumped
          ? crowd.spawn('resident', post.at, plan, false)
          : crowd.spawnCrowd('spawn-room', [1, 1], { mix: { resident: 1 }, zones: ['floor'], schedule: () => plan, loop: false })[0]
        if (!b) continue
        for (const v of postAccess(post)) (b.access as Set<string>).add(v)
        b.dress(NAMED_CAST[id])
        this.o.bindCast(b.id, id)
        this.crew.set(id, b)
      }
    }
  }
}
