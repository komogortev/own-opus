/**
 * Who says what in each phase, routed to the scene (owner 2026-12-03: wire the Zoo, Reception and Concert content).
 * Headless: no DOM, no three. The scene feeds `approach(npcId)` from the crowd's `near:<npcId>` stimulus, routes
 * choices with `answer()`, and tells it the episode flow:
 *  - `episodeStarted(ep)`: Reception / Concert → that phase's staff lines; the Reception's guests carry the tone
 *    choices (`RECEPTION_CHOICES`, one per guest in arrival order); at the Concert the fourth assistant asks for the
 *    word to the hall (`CONCERT_CHOICE`) before their own line. Opening / Zoo → no staff talk (the Opening has the lab
 *    interview; in the Zoo he is behind the glass);
 *  - `breakStarted(after)`: the roam after the Zoo plays the Zoo lines (said once the walls are down), the roam after
 *    the Reception plays `Roam2`, any other roam plays the Roam lines;
 *  - after hours (`clock`) a roam's talk is the night-duty person's `Night` line;
 *  - everyone else he comes near (guards, baristas, visitors) barks a one-liner from the phase's pool, with a cooldown.
 *    Once disclosure is broken, visitors draw from their `disclosed` pool instead of the phase's.
 * Tone answers count exactly as the engine's own choices do (`applyChoice`): stance counters (global + speaker), the
 * log, and the motif the reply grants, so the concert's threshold and opus read them. A reply may also move the
 * public's mood. A staff line may break disclosure or bring a follow-up line.
 */
import { castEntry, type CastId } from '@/characters/cast'
import { BARKS, type BarkRole, type Phase, type TalkPhase } from '@/narrative/content/staffLines'
import { ARCHIVE_MOTIFS } from '@/narrative/content/playbackContent'
import { CONCERT_CHOICE, RECEPTION_CHOICES, toChoicePayload, VISIT_MOTIFS, type ToneChoice } from '@/narrative/content/visitContent'
import type { ChoicePresentedPayload } from '@/narrative/engine/types'
import type { MotifRegistry } from '@/narrative/motifs'
import { logChoice } from '@/narrative/branchLog'
import { appendLog, COUNTERS, FLAGS, npc, type NarrativeState } from '@/narrative/store'
import { THREAD_MOTIFS } from '@/narrative/content/threads'
import { DROP_TEXTS, END_BEAT_MOTIFS } from '@/narrative/content/endBeats'
import { EASY_CONCERT_CALL, EASY_CONCERT_HELD, EASY_CONCERT_PRINTED } from '@/narrative/content/modeLines'
import { concertDue, requestConcert, rulesFor } from '@/narrative/modes'
import { ThreadBook } from './threadBook'
import type { EpisodeId } from '@/station/venueDirector'
import { LabInterview, type DenyStep } from './labInterview'
import { nightOf, overnight, PERSONNEL, phaseForClock, playableByStaff, type Line, type PersonnelId } from './personnel'

export const TONE_PREFIX = 'tone:'
export const TALK_PREFIX = 'talk:'
/** Seconds before the same body barks again, and between any two barks. */
export const BARK_COOLDOWN = { body: 45, any: 4 }


export interface PhaseTalkOptions {
  present: (p: ChoicePresentedPayload) => void
  /** A bark: never a dialog. `passing`: he only walked by (shown briefly); else said to him (it waits on the bar). */
  bark: (speaker: string, text: string, passing?: boolean) => void
  /** The personnel's bodies on board now. */
  staff: () => ReadonlyMap<PersonnelId, string>
  /** A generic body's role (null: not a barker, e.g. the personnel). */
  roleOf: (npcId: string) => BarkRole | null
  /** The guests' bodies present now, in arrival order. */
  visitors: () => readonly string[]
  /** The narrative state the answers count in, and its motif registry (the visit motifs are added to it). */
  state: () => NarrativeState
  motifs: MotifRegistry
  /** Easy mode shows the stance on the options. */
  showStance: () => boolean
  /** Seconds (the station's real time); drives the bark cooldowns. */
  now: () => number
  rnd?: () => number
  /** Station clock, minutes since day 1 00:00: after hours a roam turns to the night line. Absent: no night. */
  clock?: () => number
  /** Which lines play in a phase (default: the content's playable lines). A test swaps it to prove the wiring. */
  linesFor?: (phase: TalkPhase) => Partial<Record<PersonnelId, Line[]>>
  /** A motif was granted here (once per motif: a repeat grant is not one). N1.5: the scene's motif toast. */
  onMotif?: (id: string) => void
  /** N4: cast a body as a narrative character (`EpisodeWiring.bind`): the Zoo's pilot, critic and child. */
  bindCast?: (npcId: string, cast: string) => void
  /** A tone choice was put to him by this body (Reception pass T-A: the asker and he turn to each other). */
  onAsk?: (npcId: string) => void
  /** A body's tone choice was answered with this reply (Reception pass T-A: the asker reacts by its stance and mood). */
  onToneAnswered?: (npcId: string, picked: ToneChoice['options'][number]) => void
  /** A staff line was answered (the first roam lets Feld go once his body check is answered; `OpeningDay.staffAnswered`). */
  onStaffAnswer?: (npcId: string, line: Line, option: number) => void
  /** Q131: a compliance line's answer (the Doctor's "stay up here", Q64), as `openingInterview`'s `denyHandler`. */
  onDeny?: (step: DenyStep, npcId: string, line: Line) => void
}

/** The counter that holds when the line marked `mark` was first answered, station minutes. */
const askedAt = (mark: string) => `asked:${mark}`

/** The title a guest's tone choice gives them (the dialog's speaker; the Reception's name tag, pass S-A). */
export const guestTitle = (c: ToneChoice): string => GUEST_TITLE[c.as] || castEntry(c.speaker as CastId).title

const GUEST_TITLE: Record<ToneChoice['as'], string> = {
  critic: 'Critic', patron: 'Patron', journalist: 'Journalist', 'young musician': 'Young musician', child: 'Child', host: '',
  pilot: 'Pilot', visitor: 'Visitor', staff: '', hall: 'The hall',
}

export class PhaseTalk {
  readonly staffTalk: LabInterview
  private phaseNow: TalkPhase | null = null
  /** The phase asked for, before the clock: what `refresh` re-begins, so the morning takes the night line out. */
  private basePhase: TalkPhase | null = null
  /** Body id → its line queue (the list `staffTalk` walks; a follow-up is inserted into it). */
  private readonly queues = new Map<string, Line[]>()
  /** N8: a follow-up marked `now` was queued; it is put to him as soon as the answer is through. */
  private replyFrom: string | null = null
  private barkPhase: Phase = 'Opening'
  /** Body id → the tone choice it carries (not yet answered). */
  private readonly tones = new Map<string, ToneChoice>()
  private readonly answered = new Set<string>()
  /** Guests who already answered their choice (they bark from then on). */
  private readonly spoke = new Set<string>()
  private toneAsking: { npcId: string; choice: ToneChoice; options: ToneChoice['options']; done?: (option: number) => void } | null = null
  /** N4: the thread stages (personnel ladders, the recurring visitors, the Zoo's glass choice). */
  readonly threads: ThreadBook
  private readonly lastBark = new Map<string, number>()
  private lastAnyBark = -Infinity
  /** Roles whose `first` line he has heard (the receptionist's "you cannot leave", O73). */
  private readonly firstSaid = new Set<BarkRole>()
  readonly barked: { speaker: string; text: string }[] = []

  constructor(private readonly o: PhaseTalkOptions) {
    this.staffTalk = new LabInterview({
      present: o.present,
      goal: Infinity,
      anyAnswerAdvances: true,
      prefix: TALK_PREFIX,
      // Playtest B4: with no date named, nothing speaks of "tomorrow" (read as asked, so "Print it" turns it).
      wording: (line) => (line.undated && this.concertHeld() ? line.undated : line.text),
      ready: (line) => this.waited(line),
      onDeny: (step, npcId, line) => o.onDeny?.(step, npcId, line),
      // A staff line whose first option grants a motif (the archive voice, source gap 3).
      onAnswer: (npcId, line, option) => {
        o.onStaffAnswer?.(npcId, line, option)
        const broke = this.afterStaffAnswer(npcId, line, option)
        const tag = line.callsConcert ? 'concert' : broke ? 'disclosure' : undefined
        logChoice(o.state(), `${TALK_PREFIX}${npcId}`, { option, ...(tag ? { tag } : {}) }, npcId)
        if (option !== 0 || !line.grants) return
        const s = o.state()
        if (s.motifs.includes(line.grants)) return
        s.motifs.push(line.grants)
        appendLog(s, { kind: 'motif', motifId: line.grants, npcId: o.motifs.get(line.grants)?.from ?? 'staff' })
        o.onMotif?.(line.grants)
      },
    })
    for (const m of [...VISIT_MOTIFS, ...ARCHIVE_MOTIFS, ...THREAD_MOTIFS, ...END_BEAT_MOTIFS]) if (!o.motifs.has(m.id)) o.motifs.add(m)
    this.threads = new ThreadBook({ state: o.state, bind: o.bindCast })
  }

  /** The phase whose staff lines play now (null: none). */
  get phase(): TalkPhase | null {
    return this.phaseNow
  }

  episodeStarted(ep: EpisodeId): void {
    this.barkPhase = ep === 'Resident' ? 'Roam' : ep
    this.answered.clear()
    this.spoke.clear()
    this.threads.episodeStarted()
    if (ep === 'Reception' || ep === 'Concert') this.begin(ep)
    else this.stop()
  }

  breakStarted(after: EpisodeId): void {
    this.threads.breakStarted(after)
    this.begin(after === 'Zoo' ? 'Zoo' : after === 'Reception' ? 'Roam2' : 'Roam')
    this.barkPhase = 'Roam'
  }

  /** (Re)start a phase's staff lines with the bodies on board now (also after a shift change). */
  begin(asked: TalkPhase): void {
    const total = this.o.clock?.()
    const phase = total === undefined ? asked : phaseForClock(asked, total)
    this.basePhase = asked
    this.phaseNow = phase
    const lines = (this.o.linesFor ?? ((p) => playableByStaff(p, this.o.state().enums.substrate)))(phase)
    const staff = this.o.staff()
    const onDuty = phase === 'Night' ? overnight(nightOf(total!)!) : null
    const held = this.o.state().motifs
    this.queues.clear()
    for (const [id, npcId] of staff) {
      if (onDuty && id !== onDuty) continue
      // A line that offers a motif he already holds is not offered again.
      const queue = (lines[id] ?? []).filter((l) => !l.grants || !held.includes(l.grants))
      if (id === 'pr' && asked === 'Roam2' && this.concertHeld()) queue.push(EASY_CONCERT_CALL) // D4-A: easy's concert is when he says
      if (queue.length) this.queues.set(npcId, queue)
    }
    this.staffTalk.begin(
      [...staff].filter(([, npcId]) => this.queues.has(npcId)).map(([id, npcId]) => ({ npcId, speaker: PERSONNEL[id].title, lines: this.queues.get(npcId)! })),
    )
    this.tones.clear()
    if (!this.toneAsking?.done) this.toneAsking = null // an end beat outlives a re-deal (review 2026-12-04 finding 1)
    if (phase === 'Concert') {
      const pr = staff.get('pr')
      if (pr && !this.answered.has(CONCERT_CHOICE.id)) this.tones.set(pr, CONCERT_CHOICE)
    }
  }

  /** The open question whose answer the flow waits on (an end beat), or null: a shift change must not take it back. */
  openFlowChoice(): string | null {
    return this.toneAsking?.done ? `${TONE_PREFIX}${this.toneAsking.choice.id}` : null
  }

  /** Re-begin the current phase (the bodies changed); keeps what was answered. */
  refresh(): void {
    if (this.phaseNow) this.begin(this.basePhase!)
  }

  stop(): void {
    this.phaseNow = null
    this.staffTalk.stop()
    this.tones.clear()
    this.toneAsking = null
  }

  /**
   * He pressed interact at a body (owner 2026-12-03: dialogs open on the key, not on proximity): a tone choice, else a
   * staff line, else a bark (cooldowns waived: he asked). True when something was said.
   */
  approach(npcId: string): boolean {
    if (this.toneAsking || this.staffTalk.busy) return false
    if (this.phaseNow === 'Reception') this.assignGuests()
    const tone = this.tones.get(npcId)
    if (tone && !this.answered.has(tone.id)) return this.askTone(npcId, tone)
    if (this.staffTalk.approach(npcId)) return true
    const stage = this.threadFor(npcId)
    if (stage) return this.askTone(npcId, stage)
    if (this.zooLine(npcId)) return true
    const glass = this.glassFor(npcId)
    if (glass) return this.threads.holdGlass(npcId), this.askTone(npcId, glass)
    return this.tryBark(npcId, true)
  }

  /** He walked into a body's personal space: only an ambient bark, under the cooldowns; never a dialog. */
  ambient(npcId: string): boolean {
    return this.zooLine(npcId, true) || this.tryBark(npcId)
  }

  /**
   * End beats (N5): ask `choice` now, off any body (T17, T18 after the hall). The answer counts as a tone answer;
   * `done(option)` follows it.
   */
  ask(choice: ToneChoice, done?: (option: number) => void): void {
    this.askTone('', choice, done)
  }

  /** D4-A: easy has no date; the concert waits until he names it (the fourth assistant's line). True = hold it. */
  concertHeld(): boolean {
    const s = this.o.state()
    return s.enums.mode === 'easy' && !concertDue(s, rulesFor(s))
  }

  /** Sleep before the concert is named (easy): another day on board, said by the fourth assistant. */
  holdConcert(): boolean {
    if (!this.concertHeld()) return false
    this.o.bark(PERSONNEL.pr.title, EASY_CONCERT_HELD)
    return true
  }

  /** T11: a found drop that carries text (the folded note) is read out; the rest are décor. */
  readDrop(kindId: string): boolean {
    const t = DROP_TEXTS[kindId]
    if (!t) return false
    this.o.bark(t.speaker, t.text)
    return true
  }

  /** True when `npcId` has a dialog for him (a tone choice or a staff line). Asks nothing. */
  hasDialog(npcId: string): boolean {
    if (this.phaseNow === 'Reception') this.assignGuests()
    const tone = this.tones.get(npcId)
    if (tone && !this.answered.has(tone.id)) return true
    if (this.staffTalk.has(npcId) || this.threadFor(npcId)) return true
    // The crew (O73 O76 O78): marked until he has heard their first line.
    const role = this.o.roleOf(npcId)
    if (role && BARKS[role].first && !this.firstSaid.has(role)) return true
    if (this.barkPhase !== 'Zoo') return false
    this.threads.castZoo(this.o.visitors())
    return !!this.threads.zooLine(npcId) || !!this.glassFor(npcId)
  }

  /** The Reception's guests who carry a question not yet asked and answered, body id → choice (arrival order). */
  guests(): ReadonlyMap<string, ToneChoice> {
    if (this.phaseNow === 'Reception') this.assignGuests()
    return new Map([...this.tones].filter(([, c]) => c.id !== CONCERT_CHOICE.id && !this.answered.has(c.id)))
  }

  /** True when `npcId` can at least bark (a guard, a barista, a visitor, the crew). */
  canChat(npcId: string): boolean {
    return this.o.roleOf(npcId) !== null
  }

  /** True for every choice this owns (talk: or tone:), false otherwise. */
  answer(choiceId: string, option: number): boolean {
    if (this.staffTalk.answer(choiceId, option)) {
      const r = this.replyFrom
      this.replyFrom = null
      if (r) this.staffTalk.approach(r) // N8: her reply, on the same card
      return true
    }
    if (!choiceId.startsWith(TONE_PREFIX)) return false
    const a = this.toneAsking
    if (!a || choiceId !== `${TONE_PREFIX}${a.choice.id}`) return true // stale
    this.toneAsking = null
    const picked = a.options[option]
    if (!picked) return true
    this.answered.add(a.choice.id)
    this.spoke.add(a.npcId)
    this.tones.delete(a.npcId)
    const s = this.o.state()
    const key = COUNTERS.stance(picked.stance)
    s.counters[key] = (s.counters[key] ?? 0) + 1
    npc(s, a.choice.speaker).stances[picked.stance]++
    appendLog(s, { kind: 'choice', npcId: a.choice.speaker, stance: picked.stance, choiceId: a.choice.id, option })
    logChoice(s, choiceId, { option, stance: picked.stance, ...(picked.breaksDisclosure ? { tag: 'disclosure' as const } : {}) }, a.choice.speaker)
    if (picked.grants && !s.motifs.includes(picked.grants)) {
      s.motifs.push(picked.grants)
      appendLog(s, { kind: 'motif', motifId: picked.grants, npcId: a.choice.speaker })
      this.o.onMotif?.(picked.grants)
    }
    if (picked.breaksDisclosure) s.flags[FLAGS.disclosureBroken] = true
    if (picked.mood) {
      s.counters[COUNTERS.publicMood] = (s.counters[COUNTERS.publicMood] ?? 0) + picked.mood
      appendLog(s, { kind: 'custom', npcId: a.choice.speaker, choiceId: a.choice.id, label: `public_mood ${picked.mood > 0 ? '+' : ''}${picked.mood}` })
    }
    this.threads.answered(a.choice, picked)
    if (a.npcId) this.o.onToneAnswered?.(a.npcId, picked)
    a.done?.(option)
    return true
  }

  /** What a staff answer does beyond its motif: break disclosure (if a guest is there to hear), or bring a follow-up. True: it broke disclosure. */
  private afterStaffAnswer(npcId: string, line: Line, option: number): boolean {
    if (line.marks) this.o.state().counters[askedAt(line.marks)] ??= this.o.clock?.() ?? 0 // the first asking counts
    const broke = !!line.breaksDisclosure && option === 0 && this.o.visitors().length > 0
    if (broke) this.o.state().flags[FLAGS.disclosureBroken] = true
    if (line.callsConcert && option === 0) {
      requestConcert(this.o.state())
      this.o.bark(PERSONNEL.pr.title, EASY_CONCERT_PRINTED)
    }
    if (line.followUp?.on === option) {
      const queue = this.queues.get(npcId)
      queue?.splice(queue.indexOf(line) + 1, 0, line.followUp.line)
      if (line.followUp.now) this.replyFrom = npcId
    }
    return broke
  }

  /** A line that follows on another waits its station time after it (playtest C4: not seconds after the question). */
  private waited(line: Line): boolean {
    if (!line.waits) return true
    const at = this.o.state().counters[askedAt(line.waits.mark)]
    const now = this.o.clock?.()
    return at !== undefined && (now === undefined || now - at >= line.waits.minutes)
  }

  /** The Reception's guests, in arrival order, each take the next unasked tone choice. */
  private assignGuests(): void {
    const taken = new Set([...this.tones.values()].map((c) => c.id))
    const free = [...RECEPTION_CHOICES, ...this.threads.receptionExtras()].filter((c) => !taken.has(c.id) && !this.answered.has(c.id))
    for (const id of this.o.visitors()) {
      if (!free.length) break
      if (!this.tones.has(id) && !this.spoke.has(id)) this.tones.set(id, free.shift()!)
    }
  }

  /** The next thread stage a staff body offers now (N4), or null. */
  private threadFor(npcId: string): ToneChoice | null {
    for (const [id, body] of this.o.staff()) if (body === npcId) return this.threads.personnelStage(id)?.choice ?? null
    return null
  }

  /** The Zoo: a recurring visitor's line at the glass, said once (heard → their thread begins). */
  private zooLine(npcId: string, passing = false): boolean {
    if (this.barkPhase !== 'Zoo') return false
    this.threads.castZoo(this.o.visitors())
    const l = this.threads.zooLine(npcId)
    if (!l) return false
    this.threads.heardZooLine(l.role)
    this.barked.push({ speaker: l.speaker, text: l.text })
    this.o.bark(l.speaker, l.text, passing)
    return true
  }

  private glassFor(npcId: string): ToneChoice | null {
    if (this.barkPhase !== 'Zoo' || this.o.roleOf(npcId) !== 'visitor') return null
    return this.threads.glassChoice(npcId, this.answered)
  }

  private askTone(npcId: string, c: ToneChoice, done?: (option: number) => void): boolean {
    const substrate = this.o.state().enums.substrate
    const hour = Math.floor(((this.o.clock?.() ?? 9 * 60) % 1440) / 60)
    const said = c.undated && this.concertHeld() ? { ...c, prompt: c.undated } : c.pastMorning && !(hour >= 5 && hour < 12) ? { ...c, prompt: c.pastMorning } : c
    const p = toChoicePayload(said, guestTitle(c), { substrate, showStance: this.o.showStance() })
    const options = c.options.filter((x) => !x.dependsOn && (!x.substrate || x.substrate === substrate))
    this.toneAsking = { npcId, choice: c, options, ...(done ? { done } : {}) }
    this.o.present({ ...p, choiceId: `${TONE_PREFIX}${c.id}` })
    if (npcId) this.o.onAsk?.(npcId)
    return true
  }

  private tryBark(npcId: string, asked = false): boolean {
    const role = this.o.roleOf(npcId)
    if (!role) return false
    const t = this.o.now()
    if (!asked && (t - this.lastAnyBark < BARK_COOLDOWN.any || t - (this.lastBark.get(npcId) ?? -Infinity) < BARK_COOLDOWN.body)) return false
    const disclosed = this.o.state().flags[FLAGS.disclosureBroken] ? BARKS[role].disclosed : undefined
    const pool = [...BARKS[role].any, ...(disclosed ?? BARKS[role][this.barkPhase] ?? [])]
    const first = asked && !this.firstSaid.has(role) ? BARKS[role].first : undefined
    if (first) this.firstSaid.add(role)
    const text = first ?? pool[Math.floor((this.o.rnd ?? Math.random)() * pool.length) % pool.length]
    const speaker = barkSpeaker(role)
    this.lastBark.set(npcId, t)
    this.lastAnyBark = t
    this.barked.push({ speaker, text })
    this.o.bark(speaker, text, !asked)
    return true
  }
}

/** Who a bark is shown under: the generic roles by their job, the crew (O73 O76 O78) by their cast title. */
export function barkSpeaker(role: BarkRole): string {
  if (role === 'guard') return 'Guard'
  if (role === 'barista') return 'Barista'
  if (role === 'visitor') return 'Visitor'
  return castEntry(role).title
}
