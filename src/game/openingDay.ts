/**
 * The Opening as a scene (scene pass 2026-12-04, owner pick S-A + L-A + T-A; assessment
 * `docs/research/opening-assessment-2026-12-04.md`). The lab interview (`LabInterview`) keeps the exit rule the owner
 * set: three yes answers end the Opening. This adds what the player sees and hears around it:
 *  - L-A: he wakes in the `opening.wake` light (dim, one white light on the bed, close haze hiding the station behind
 *    the lab's glass); his first answer brings the room up (`opening.lab`, 6 s); when the lab lets him go the station
 *    comes back (`street`, 4 s);
 *  - T-A: the speaker turns to him when a line is put to him (`asked`); his answer gets a reaction without words
 *    (`answered`: a yes, a nod; a no, the speaker and a colleague exchange a look, then turn back to him); the hint
 *    counts his yes answers ("1 of 3"); if the third yes comes before the Doctor has put the lines he must hear (who he
 *    is a copy of, that he cannot leave), she says them, without their questions, before the mode line (`complete`),
 *    and stays facing him until she has (`breakStarted`);
 *  - S-A: the lab's street door carries a marker from the end of the Opening until he is out of the lab (`marks`);
 *  - O96 (Q53 `[assumed]`): the Doctor's last line gives him his goal (`goal`, shown in the HUD). Since N1 (playthrough
 *    notes 2026-12-05, owner option A) that goal is his bed; the Concert's music is given at the meeting she promised,
 *    when the break after the Zoo starts (`breakStarted`, said through `say`).
 * Headless: the scene gives the bodies, his position and the mood rig.
 */
import type { MoodId } from '@/render/episodeMood'
import type { Line } from '@/narrative/content/staffLines'
import { LINE_GAP_S, readerGap, type QueuedLine } from '@/episodes/lineQueue'
import type { Target } from '@/episodes/interact'
import type { Stop } from '@/station/npc/NpcPawn'
import { PAVILIONS, inRoom } from '@/station/pavilions'
import { deckFloorY } from '@/station/sectorLayout'
import { LAB_BED, LAB_DOOR } from '@/station/venueDressings'
import type { StoryLog } from './storyLog'
import type { StaffShifts } from './staffShifts'
import type { StationLayer } from '@/station/StationLayer'
import { OPENING_LINES, PERSONNEL, placements } from '@/episodes/personnel'
import { BED_GOAL, CONCERT_GOAL } from '@/narrative/content/goals'
import { INTENTS } from '@/narrative/content/intents'
import type { PersonnelId } from '@/episodes/personnel'

/** The room comes up over this long after his first answer, s. */
export const LAB_UP_S = 6
/** The station comes back over this long when the Opening ends, s. */
export const LET_OUT_S = 4
/** A "no": the look the speaker and a colleague exchange before turning back to him, s (his time; see `crowdSpeed`). */
export const GLANCE_S = 1.6
/** The door marker's height over the deck 2 floor, m. */
export const DOOR_MARK_Y = 2.4

const Y2 = deckFloorY(2)
const LAB = PAVILIONS.find((p) => p.id === 'lab')!
const FOREVER: [number, number] = [1e6, 1e6]

/** What OpeningDay needs of a body. */
export interface LabBody {
  readonly feet: readonly [number, number, number]
  readonly volume?: string | null
  face(x: number, z: number): void
  bow(): void
  reschedule(stops: Stop[], loop?: boolean): void
}

export interface OpeningDayOptions {
  story: Pick<StoryLog, 'say'>
  /** The lab interview's counts and what each person has put to him. */
  interview: () => { readonly isActive: boolean; readonly counts: { yes: number }; readonly goal: number; heard(npcId: string): readonly Line[]; has(npcId: string): boolean } | undefined
  /** A lab person's body by NPC id. */
  body: (npcId: string) => LabBody | undefined
  /** The Doctor's NPC id while she is on board. */
  doctor: () => string | undefined
  /** The lab people's NPC ids (for the look on a "no"). */
  lab: () => readonly string[]
  /** The Doctor's lines this Opening (the closing ones are taken from these) and her title. */
  doctorLines: readonly Line[]
  doctorTitle: string
  /** Where the Doctor goes once she has said her closing lines (her free-roam spot). */
  afterwards: Stop
  him: () => { x: number; z: number }
  /**
   * NPC time runs this many times his (Settings → Time, the dev F key): a dwell counts crowd seconds while the lines
   * are timed on the wall clock, so the hold and the look are scaled by it (review: at ×4 she left after a quarter of her lines).
   */
  crowdSpeed?: () => number
  mood?: () => { set(id: MoodId, rampS?: number): void } | undefined
  /** N1: lines said to him outside the interview (the meeting after the Zoo); the scene's voice queue. */
  say?: (lines: QueuedLine[]) => void
  /** A person's NPC id while they are on board (the intent table's `staysIn`: Feld in the lab). */
  staffId?: (who: PersonnelId) => string | undefined
  /** A person's place in the roam (where they go once `staysIn` lets them go). */
  roamSpot?: (who: PersonnelId) => Stop
}

export class OpeningDay {
  /** The Opening is on. */
  private active = false
  /** His first answer has brought the room up. */
  private lit = false
  /** How long the Doctor's closing lines take at the reader's pace when the break starts (her hold), s; 0: none. */
  private closingS = 0
  /** The door marker is up (from the end of the Opening until he is out of the lab). */
  doorOpen = false
  /** An Opening light is on (it goes back to the street at the end, however the Opening ends). */
  private moodOn = false
  /**
   * His current goal (O96, Q53 `[assumed]`; N1): the bed from the first roam until the Zoo morning; the Concert's music
   * from the meeting after the Zoo until the Concert starts. Null: no goal.
   */
  goal: string | null = null
  /** Who the first roam keeps in the lab until he answers their line (`INTENTS.Roam[who].staysIn`). */
  private readonly kept = new Set<PersonnelId>()

  constructor(private readonly o: OpeningDayOptions) {}

  /** A roam line was answered: a person kept in the lab for it goes to their roam place (owner: "keep him in the lab"). */
  staffAnswered(npcId: string, line: Line): void {
    for (const who of this.kept) {
      if (INTENTS.Roam[who]?.staysIn?.until !== line || this.o.staffId?.(who) !== npcId) continue
      this.kept.delete(who)
      const spot = this.o.roamSpot?.(who)
      if (spot) this.o.body(npcId)?.reschedule([spot])
      this.o.story.say(`${who} goes to their roam place`)
    }
  }

  episodeStarted(episode: string): void {
    this.active = episode === 'Opening'
    this.lit = false
    this.closingS = 0
    this.doorOpen = false
    this.moodOn = this.active
    if (this.active || episode === 'Concert' || this.goal === BED_GOAL.hint) this.goal = null // N1: he slept; the bed is done
    if (this.active) this.o.mood?.()?.set('opening.wake', 0)
  }

  /** A line was put to him: the speaker turns to him. */
  asked(npcId: string): void {
    const him = this.o.him()
    this.o.body(npcId)?.face(him.x, him.z)
  }

  /** His answer to `npcId`'s line: the room comes up on the first; a nod for a yes, an exchanged look for a no. */
  answered(npcId: string, _line: Line, option: number): void {
    if (!this.active) return
    if (!this.lit) {
      this.lit = true
      this.o.mood?.()?.set('opening.lab', LAB_UP_S)
    }
    const b = this.o.body(npcId)
    if (!b) return
    const him = this.o.him()
    if (option === 0 || _line.ack) {
      b.face(him.x, him.z)
      b.bow()
      return
    }
    const other = this.o.lab().filter((id) => id !== npcId).map((id) => this.o.body(id)).find(Boolean)
    const target = other ? [other.feet[0], other.feet[2]] as const : [LAB_BED.x, LAB_BED.z] as const
    const look = GLANCE_S * this.speed()
    b.reschedule([this.stand(b, look, target), this.stand(b, FOREVER[0], [him.x, him.z])])
    if (other) other.reschedule([this.stand(other, look, [b.feet[0], b.feet[2]]), this.stand(other, FOREVER[0], [him.x, him.z])])
    this.o.story.say('a look passes between the lab people')
  }

  /**
   * The third yes: the lines the Doctor has not put to him yet that he must hear, as statements (said before the mode
   * line); the light starts back to the station's and the door is marked.
   */
  complete(): QueuedLine[] {
    const doctor = this.o.doctor()
    const heard = doctor ? this.o.interview()?.heard(doctor) ?? [] : []
    const unsaid = doctor ? this.o.doctorLines.filter((l) => l.closing && !heard.includes(l)) : []
    // O96: her last line gives him his goal (said whether or not she had lines left); N1: the bed.
    const said = [...unsaid.map((l) => l.closing!), ...(doctor ? [BED_GOAL.given] : [])]
    this.closingS = said.reduce((s, t) => s + readerGap()(t), 0)
    this.active = false
    this.doorOpen = true
    this.moodOn = false
    this.o.mood?.()?.set('street', LET_OUT_S)
    this.o.story.say(unsaid.length ? `the Doctor says what was left unsaid (${unsaid.length})` : 'the lab lets him go')
    return said.map((text) => ({ speaker: this.o.doctorTitle, text }))
  }

  /** The break after the Opening sends everyone to their roam spots; the Doctor first says her closing lines to him. */
  breakStarted(after: string): void {
    if (after === 'Zoo') {
      // N1: the meeting she promised in the Opening gives him his task.
      this.goal = CONCERT_GOAL.hint
      this.o.say?.([{ speaker: this.o.doctorTitle, text: CONCERT_GOAL.given }])
      return
    }
    if (after !== 'Opening') return
    this.goal = BED_GOAL.hint // the first roam: the goal is his (also when the Opening ended without the interview)
    // The intent table's `staysIn`: Feld stays in the lab, facing him, until his body check is answered.
    for (const [who, row] of Object.entries(INTENTS.Roam) as [PersonnelId, (typeof INTENTS.Roam)[PersonnelId]][]) {
      const id = row?.staysIn && this.o.staffId?.(who)
      const b = id ? this.o.body(id) : undefined
      if (!b) continue
      const him = this.o.him()
      b.reschedule([this.stand(b, FOREVER[0], [him.x, him.z])])
      this.kept.add(who)
    }
    // Ended without the interview (N, the menu's next episode): the light still goes back to the station's.
    if (this.moodOn) {
      this.moodOn = false
      this.active = false
      this.o.mood?.()?.set('street', LET_OUT_S)
    }
    if (!this.closingS) return
    const doctor = this.o.doctor()
    const b = doctor ? this.o.body(doctor) : undefined
    const him = this.o.him()
    // Her lines at the reader's pace (`readerGap`, the Concert's voice queue), and the mode line after them.
    if (b) b.reschedule([this.stand(b, (this.closingS + 2 * LINE_GAP_S) * this.speed(), [him.x, him.z]), this.o.afterwards])
    this.closingS = 0
  }

  /** The hint over a lab person while the interview runs: his yes answers so far ("Talk to Ilse Brandt (1 of 3)"). */
  hint(t: Target | undefined): Target | undefined {
    const iv = this.o.interview()
    if (!t || t.kind !== 'npc' || !iv?.isActive || !Number.isFinite(iv.goal) || !iv.counts.yes || !iv.has(t.id)) return t // Q131: no count once the greeting ends it
    return { ...t, label: `${t.label} (${iv.counts.yes} of ${iv.goal})` }
  }

  /** The door marker while it is up; it comes down once he is out of the lab. */
  marks(): [number, number, number][] {
    if (!this.doorOpen) return []
    const him = this.o.him()
    if (!inRoom(LAB, him.x, him.z)) {
      this.doorOpen = false
      return []
    }
    return [[LAB_DOOR.x, Y2 + DOOR_MARK_Y, LAB_DOOR.z]]
  }

  private speed(): number {
    return Math.max(1, this.o.crowdSpeed?.() ?? 1)
  }

  private stand(b: LabBody, s: number, face: readonly [number, number]): Stop {
    return { volume: b.volume ?? 'room-ne-a', at: [b.feet[0], b.feet[1], b.feet[2]], dwell: [s, s], face }
  }
}

/** The scene's side: the staff bodies from the shifts, his feet, the mood rig, the Doctor's lines and her roam spot. */
export function openingStageHooks(
  layer: Pick<StationLayer, 'mood' | 'walker' | 'crowdSpeed'>,
  shifts: () => Pick<StaffShifts, 'staff'> | undefined,
): Omit<OpeningDayOptions, 'story' | 'interview'> {
  const staff = () => [...(shifts()?.staff.values() ?? [])]
  const roam = placements('Roam').director
  const spots = placements('Roam')
  return {
    staffId: (who) => shifts()?.staff.get(who)?.id,
    roamSpot: (who) => ({ volume: spots[who].volume, at: spots[who].at, dwell: FOREVER, face: spots[who].face }),
    body: (id) => staff().find((b) => b.id === id),
    doctor: () => shifts()?.staff.get('director')?.id,
    lab: () => staff().filter((b) => b.volume === 'room-ne-a').map((b) => b.id),
    doctorLines: OPENING_LINES.director ?? [],
    doctorTitle: PERSONNEL.director.title,
    afterwards: { volume: roam.volume, at: roam.at, dwell: FOREVER, face: roam.face },
    him: () => layer.walker.position,
    crowdSpeed: () => layer.crowdSpeed,
    mood: () => layer.mood,
  }
}
