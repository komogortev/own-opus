/**
 * What the station does when the episode director moves, and what the prompt points do on yes (M4.6b, moved out of
 * `StationModule`). The handlers are registered in `wire()` in the order the scene registered them before M4: bus
 * subscribers run in registration order, and that order is behaviour (the personnel are placed before the talk deals
 * its lines; the live points are set before the Zoo begins).
 */
import type { DirectorEvents, EpisodeDirector, EpisodeId, createEventBus } from '@/station/venueDirector'
import type { StationCrowd } from '@/station/npc/crowd'
import type { Lift } from '@/station/Lift'
import { LEAVE_LINES } from '@/narrative/content/staffLines'
import type { ChoicePresentedPayload } from '@/narrative/engine/types'
import { CHOICE_PREFIX as LAB_PREFIX, type LabInterview } from '@/episodes/labInterview'
import { barkSpeaker, TONE_PREFIX, type PhaseTalk } from '@/episodes/phaseTalk'
import { POINT_PREFIX, type PromptPoints } from '@/episodes/dayCycle'
import { OPENING_LINES, PERSONNEL, type Phase, type PersonnelId } from '@/episodes/personnel'
import { beep } from '@/episodes/beep'
import { INTENTS } from '@/narrative/content/intents'
import type { StaffShifts } from './staffShifts'
import type { ZooDay } from './zooDay'
import type { OpeningDay } from './openingDay'
import type { ReceptionDay } from './receptionDay'
import type { Concert } from './concert'
import type { StoryLog } from './storyLog'

/** Dialog choice id prefix of the roam talk. */
export const TALK_PREFIX = 'talk:'

export interface EpisodeFlowOptions {
  /** `open`: a dialog is up (Reception pass T-A: no ambient bark talks over it). */
  dialog: { withdraw(match: (c: ChoicePresentedPayload) => boolean): unknown; readonly open?: boolean }
  shifts: StaffShifts
  talk: Pick<PhaseTalk, 'episodeStarted' | 'breakStarted' | 'ambient'> & Partial<Pick<PhaseTalk, 'holdConcert' | 'ask' | 'readDrop' | 'refresh' | 'openFlowChoice'>>
  interview: Pick<LabInterview, 'begin' | 'stop'> & Partial<Pick<LabInterview, 'rebind'>>
  director: Pick<EpisodeDirector, 'between' | 'current' | 'complete' | 'resume'>
  clock: { toNextMorning(): void }
  /** `lift`: when it waits for him (O74), the receptionist's line is shown through `notice` (O73). */
  crowd: Pick<StationCrowd, 'pawns'> & { lift?: Pick<Lift, 'onHeld'> }
  zoo: ZooDay
  /** The Reception's evening (scene pass 2026-12-04); absent: the dismiss sends everyone out at once, as before. */
  reception?: Pick<ReceptionDay, 'episodeStarted' | 'breakStarted' | 'dismiss'>
  /** The Opening's light, reactions and door (scene pass 2026-12-04); absent: as before. */
  opening?: Pick<OpeningDay, 'episodeStarted' | 'breakStarted'>
  concert: Concert
  /** The prompt points (made after this, since their `onYes` calls back here). */
  prompts(): Pick<PromptPoints, 'setLive' | 'liveIds'> & Partial<Pick<PromptPoints, 'items'>>
  /** The points that ask in an episode (today `LIVE_POINTS`; E4 moves it into the episode's scene descriptor). */
  livePointsFor(episode: EpisodeId): string[]
  story: StoryLog
  /** A line on screen for the player (the bark toast). */
  notice?(speaker: string, text: string, kind?: 'line' | 'bark'): void
}

export class EpisodeFlow {
  constructor(private readonly o: EpisodeFlowOptions) {
    // N5 / T11: the Concert asks its end beats through the talk, and a found drop that carries text is read out.
    const { talk } = o
    if (talk.ask) o.concert.ask = (c, done) => talk.ask!(c, done)
    // O91 (Q50 `[assumed]`): a found drop is inspected in the dialog panel; prompt points without items: the talk reads the note out.
    o.zoo.onFound = (kind) => void (o.prompts().items?.inspect(kind) ?? talk.readDrop?.(kind))
    // O74: the lift waits while he is inside; the receptionist (O73), if she is at her desk, tells him he cannot leave.
    if (o.crowd.lift && o.notice) {
      let n = 0
      o.crowd.lift.onHeld = () => {
        if (o.shifts.crew?.has('receptionist')) o.notice!(barkSpeaker('receptionist'), LEAVE_LINES[n++ % LEAVE_LINES.length], 'line')
      }
    }
  }

  /** Subscribes every handler, in the pre-M4 order; returns the unsubscribers. */
  wire(bus: ReturnType<typeof createEventBus<DirectorEvents>>, crowdBus: StationCrowd['bus']): (() => void)[] {
    const { dialog, shifts, talk, interview, concert, zoo } = this.o
    return [
      bus.on('episode_started', (p) => {
        dialog.withdraw((c) => c.choiceId.startsWith(TALK_PREFIX) || c.choiceId.startsWith(TONE_PREFIX))
        const pl = shifts.place(p.episode as Phase, 'instant')
        talk.episodeStarted(p.episode)
        if (p.episode !== 'Opening') return
        // Q131: the intent table's Opening rows (the Doctor's greeting), if in the lab. At night
        // only the one on duty is on board (INBOX a41c9e60 d: a restart then threw here): the others keep their place
        // under a stand-in id until `rebind` finds them a body, and the end waits for the Doctor.
        const inLab = (id: PersonnelId) => pl[id].volume === 'room-ne-a'
        const speakers = (Object.keys(INTENTS.Opening) as PersonnelId[]).filter(inLab)
        interview.begin(
          speakers.map((id) => ({ npcId: shifts.staff.get(id)?.id ?? `away:${id}`, who: id, ...(id === 'director' ? { endNeeds: true as const } : {}), speaker: PERSONNEL[id].title, lines: OPENING_LINES[id] ?? [] })),
          shifts.staff.get('director')?.id, // Opening pass T-A: the Doctor speaks first
        )
        if (speakers.some((id) => !shifts.staff.has(id))) interview.rebind?.((who) => shifts.staff.get(who as PersonnelId)?.id)
      }),
      bus.on('break_started', (p) => {
        shifts.place('Roam', 'walk')
        talk.breakStarted(p.after)
      }),
      bus.on('episode_ended', () => {
        interview.stop()
        dialog.withdraw((c) => c.choiceId.startsWith(LAB_PREFIX)) // nobody is left to hear the answer
      }),
      crowdBus.on('proximity_enter', (e) => {
        const s = e as unknown as { zoneId: string; npcId?: string }
        // Walking up opens nothing (owner 2026-12-03): the interact key does; only an ambient bark here.
        if (s.zoneId.startsWith('near:') && s.npcId && !dialog.open) talk.ambient(s.npcId)
      }),
      bus.on('break_started', () => this.livePoints(['bed'])),
      bus.on('episode_started', (p) => {
        this.livePoints(this.o.livePointsFor(p.episode))
        concert.episodeStarted(p.episode)
        zoo.episodeStarted(p.episode)
        this.o.reception?.episodeStarted(p.episode)
        this.o.opening?.episodeStarted(p.episode) // after the Concert's `street` reset
      }),
      bus.on('episode_ended', () => zoo.episodeEnded()),
      bus.on('break_started', (p) => (zoo.breakStarted(), this.o.reception?.breakStarted(), this.o.opening?.breakStarted(p.after))),
    ]
  }

  /**
   * The personnel on board changed (`StaffShifts`): open roam-talk questions go back (an end beat stays) and the phase's
   * lines are dealt again; the lab interview follows its people to their new bodies.
   */
  personnelChanged(): void {
    const { dialog, talk, interview, shifts } = this.o
    const kept = talk.openFlowChoice?.()
    dialog.withdraw((c) => (c.choiceId.startsWith(TALK_PREFIX) || c.choiceId.startsWith(TONE_PREFIX)) && c.choiceId !== kept)
    talk.refresh?.()
    interview.rebind?.((who) => shifts.staff.get(who as PersonnelId)?.id)
  }

  /** The points that ask now; a point that stops asking takes its open question back. */
  livePoints(ids: string[]): void {
    this.o.prompts().setLive(ids)
    this.o.dialog.withdraw((c) => c.choiceId.startsWith(POINT_PREFIX) && !ids.includes(c.choiceId.slice(POINT_PREFIX.length)))
  }

  /** A prompt point's yes: sleep, ask the guests to leave, play the cassette, stop the Zoo's arrivals. */
  onYes(id: string): void {
    const { director, story } = this.o
    if (id === 'bed') {
      this.o.prompts().setLive([])
      // Sleep ends the day: from a break, or from a decorated-roam episode (the Reception) that has no exit of its own.
      const endsEpisode = !director.between && !!director.current
      if (endsEpisode) director.complete()
      this.o.clock.toNextMorning()
      this.o.shifts.markJumped()
      // Review 2026-12-04 finding 2: he wakes into the break after the Reception (stage 3, the roam before the Concert); its bed starts the Concert.
      if (endsEpisode) return
      // D4-A: on easy the concert is when he says; sleeping with no date named is another day on board.
      if (director.between?.after === 'Reception' && this.o.talk.holdConcert?.()) return void (this.livePoints(['bed']), story.say('no concert date named: another day on board'))
      director.resume() // the next morning
    } else if (id === 'dismiss') {
      beep()
      if (this.o.reception) this.o.reception.dismiss()
      else for (const b of this.o.crowd.pawns) if (b.archetype.id === 'visitor') b.reschedule([{ leave: true }])
      this.livePoints(this.o.prompts().liveIds.filter((x) => x !== 'dismiss'))
      story.say('the guests are asked to leave: they finish what they are doing and drift out')
      this.o.notice?.('Button', 'The guests are asked to leave. They will take a minute to drift out.') // [proposal]
    } else if (id === 'cassette') {
      beep()
      this.livePoints([])
      this.o.concert.playTape()
      story.say('the cassette plays')
    } else if (id === 'zoo-button') {
      beep()
      this.o.zoo.stopArrivals()
      story.say('button pressed: no more visitors come in; the walls go down when the last one has left')
      this.o.prompts().setLive([])
    }
  }
}
