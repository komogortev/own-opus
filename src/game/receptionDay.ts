/**
 * The Reception's evening (scene pass 2026-12-04, owner picks S-A, L-A, T-A; `docs/research/reception-assessment-2026-12-04.md`).
 * He mingles; the guests with a question ask him, and his answers form the expectation the Concert judges. This puts
 * that on screen:
 *  - S-A: the guests stand in groups of 3–4 round the cocktail tables, facing in, and drift to another table now and
 *    then; the five guests with a question (`PhaseTalk.guests`) each hold a table beside his aisle (`RECEPTION_ASK`),
 *    their name tag says who they are ("Critic"), and they turn to him once he is near (`ASKER_FACE_M`);
 *  - L-A: the evening light (`reception.evening`) eases in at the start and back to the street once the hall is empty;
 *  - T-A: when a question opens the asker and he turn to each other (`asked`); his answer gets a reaction without
 *    words (`answered`: a nod for the expected reply, a look away and a step back for himself, a turn back to the table
 *    for an evasion) and the guests near by turn to look; a party murmur sits under the scene, a step up or down with
 *    the replies' mood; on the dismiss button's yes the cap lights and the guests leave table by table
 *    (`STAGGER_S`), each with a last look at him, not all at once.
 * Headless: the crowd, the talk, the light, the sound and his turn come in as options (`receptionStageHooks`).
 */
import type { HallSound } from '@/episodes/hallSound'
import type { ToneChoice } from '@/narrative/content/visitContent'
import type { MoodId } from '@/render/episodeMood'
import { paint } from '@/render/palette'
import { guestTitle } from '@/episodes/phaseTalk'
import { recurringEntry } from '@/characters/cast'
import { deckFloorY } from '@/station/sectorLayout'
import type { StationCrowd } from '@/station/npc/crowd'
import type { Stop } from '@/station/npc/NpcPawn'
import type { StationLayer } from '@/station/StationLayer'
import { RECEPTION_ASK, RECEPTION_BUTTON_CAP, RECEPTION_TABLES, tableSpots } from '@/station/venueDressings'
import { EPISODE_START } from '@/episodes/episodeStart'
import type { StoryLog } from './storyLog'

/** An asker turns to him within this distance on his deck, m `[proposal]`. */
export const ASKER_FACE_M = 7
/** Re-face him once he is this far off a body's facing, rad (as the Zoo's watchers). */
export const FACE_TURN_RAD = 0.5
/**
 * He turns this far past the asker, rad, so the asker stands at his left shoulder in the chase camera's frame (head-on,
 * his own body hid them at 1.7 m in the pane, 2026-12-04) `[proposal]`.
 */
export const TURN_PAST_RAD = 0.65
/** Guests within this distance of an asker turn to look when the answer lands, m `[proposal]`. */
export const NEAR_LOOK_M = 4
/** The expected reply: the asker nods and keeps facing him this long, s `[proposal]`. */
export const NOD_S = 4
/** Himself: the asker looks away this long, then steps round to the far side of the table, s `[proposal]`. */
export const LOOK_AWAY_S = 2.5
/** After the dismiss: each table's group waits this much longer than the one before it, s (crowd time) `[proposal]`. */
export const STAGGER_S = 2.5
/** ...and each guest's last look at him lasts this long, s. */
export const LAST_LOOK_S: [number, number] = [1.5, 3]
/** How long a guest stands at a table before drifting to the next, s (crowd time) `[proposal]`. */
export const STAND_S: [number, number] = [40, 90]
/** The evening light's ramp at the start, and back to the street once the hall is empty, s. */
export const EVENING_RAMP_S = 3
export const EMPTY_RAMP_S = 4
/** The party murmur: full at this many guests; its level, the step per reply mood, its bounds; after the dismiss `[proposal]`. */
export const MURMUR = { fullAt: 20, base: 0.6, step: 0.08, min: 0.3, max: 0.85, afterDismiss: 0.5 }

const Y1 = deckFloorY(1)
const FOREVER: [number, number] = [1e6, 1e6]

type Pawn = StationCrowd['pawns'][number]
type Reply = ToneChoice['options'][number]

export interface ReceptionDayOptions {
  crowd: Pick<StationCrowd, 'pawns'> & Partial<Pick<StationCrowd, 'remove'>>
  story: StoryLog
  /** The guests who carry a question now (`PhaseTalk.guests`). */
  askers(): ReadonlyMap<string, ToneChoice>
  /** The station's light and haze (`StationLayer.mood`); absent in tests. */
  mood?(): { set(id: MoodId, rampS?: number): void } | undefined
  /** Run on the hall's sound, made on first use (shared with the Concert); absent in tests. */
  hall?(fn: (h: HallSound) => void): void
  /** Light (or put out) the dismiss button's cap. */
  lightButton?(lit: boolean): void
  /** Turn him to face (x, z), where he stands. */
  turnHim?(x: number, z: number): void
  rnd?(): number
}

const spotStop = (x: number, z: number, dwell: [number, number], face: readonly [number, number]): Stop => ({ volume: 'atrium-hall', at: [x, Y1, z], dwell, face })

export class ReceptionDay {
  /** The Reception is running. */
  active = false
  /** Body id → its table (index in `RECEPTION_TABLES`): the group it stands with, and leaves with. */
  readonly tableOf = new Map<string, number>()
  /** Asker body id → its asking table (index in `RECEPTION_ASK`). */
  readonly askerAt = new Map<string, number>()
  /** Asking tables taken this evening: an answered asker stays on its ring, so a later asker (the pilot's extra) never takes it. */
  readonly usedAsk = new Set<number>()
  /** The guests were put in their groups. */
  grouped = false
  /** The dismiss button was answered yes. */
  dismissed = false
  /** Sum of the answered replies' mood this evening (the murmur's step). */
  moodStep = 0
  private facingHim = new Set<string>()
  private murmurAt = -1
  private moodOn = false
  private him = { x: EPISODE_START.Reception.feet[0], y: Y1, z: EPISODE_START.Reception.feet[2] }
  /** Seconds since the Reception started (anchors in its first second are placed, later ones walk). */
  private age = 0

  constructor(private readonly o: ReceptionDayOptions) {}

  private get rnd(): () => number {
    return this.o.rnd ?? Math.random
  }

  private visitors(): Pawn[] {
    return this.o.crowd.pawns.filter((b) => b.archetype.id === 'visitor' && b.state !== 'gone')
  }

  episodeStarted(episode: string): void {
    this.tableOf.clear()
    this.askerAt.clear()
    this.usedAsk.clear()
    this.facingHim.clear()
    this.grouped = false
    this.dismissed = false
    this.moodStep = 0
    this.murmurAt = -1
    this.age = 0
    this.active = episode === 'Reception'
    if (!this.active) return
    this.o.lightButton?.(false)
    this.moodOn = true
    this.o.mood?.()?.set('reception.evening', EVENING_RAMP_S)
    this.settle()
  }

  /** The break (he slept): the light and the murmur go back to the street's if the empty hall did not already. */
  breakStarted(): void {
    if (this.moodOn) this.toStreet(2)
    this.active = false
  }

  /** The askers take their tables, then everyone else forms the groups (once there are guests). */
  private settle(): void {
    this.anchorAskers()
    if (this.grouped) return
    const guests = this.visitors().filter((b) => !this.askerAt.has(b.id))
    if (!guests.length) return
    this.grouped = true
    const ask = new Set(RECEPTION_ASK.map((a) => RECEPTION_TABLES.indexOf(a.table)))
    const start = EPISODE_START.Reception.feet
    const order = RECEPTION_TABLES.map((t, i) => ({ i, d: Math.hypot(t.x - start[0], t.z - start[2]) }))
      .filter((t) => !ask.has(t.i))
      .sort((a, b) => a.d - b.d)
      .map((t) => t.i)
    // The asking tables take two companions each, beside the asker; the other tables 3–4, nearest his start first.
    const slots: { table: number; at: [number, number] }[] = []
    RECEPTION_ASK.forEach((a) => {
      const t = RECEPTION_TABLES.indexOf(a.table)
      const a0 = Math.atan2(a.spot[1] - a.table.z, a.spot[0] - a.table.x)
      for (const at of tableSpots(a.table, 3, a0).slice(1)) slots.push({ table: t, at })
    })
    order.forEach((t, k) => {
      for (const at of tableSpots(RECEPTION_TABLES[t], 3 + (k % 2), this.rnd() * Math.PI)) slots.push({ table: t, at })
    })
    guests.forEach((b, n) => {
      const s = slots[n]
      if (!s) return
      this.tableOf.set(b.id, s.table)
      this.place(b, s.at, true)
      b.reschedule(this.standPlan(s.table, s.at), true)
    })
    this.o.story.say(`the guests stand in groups round ${new Set(this.tableOf.values()).size} tables`)
  }

  /** Stand at `at` facing the table, then drift to a spot on a neighbouring table and back. */
  private standPlan(table: number, at: [number, number]): Stop[] {
    const t = RECEPTION_TABLES[table]
    const near = RECEPTION_TABLES.map((u, i) => ({ u, i, d: Math.hypot(u.x - t.x, u.z - t.z) }))
      .filter((n) => n.i !== table)
      .sort((a, b) => a.d - b.d)
    const other = near[Math.floor(this.rnd() * Math.min(3, near.length))]?.u ?? t
    // A drift spot between the ring's own spots (offset by a fifth of a turn), so it rarely lands on someone.
    const [dx, dz] = tableSpots(other, 1, this.rnd() * 2 * Math.PI + Math.PI / 5)[0]
    return [spotStop(at[0], at[1], STAND_S, [t.x, t.z]), spotStop(dx, dz, STAND_S, [other.x, other.z])]
  }

  /** Place a body at `at` at the start (the first frame shows the groups); later it walks there. */
  private place(b: Pawn, at: [number, number], start: boolean): void {
    if (start && this.age < 1) b.walker.placeAt({ x: at[0], y: Y1, z: at[1] })
  }

  /** Every guest with a question holds an asking table, named on their tag. */
  private anchorAskers(): void {
    const askers = this.o.askers()
    for (const [id, choice] of askers) {
      if (this.askerAt.has(id)) continue
      const b = this.o.crowd.pawns.find((p) => p.id === id)
      if (!b) continue
      // Q90 (owner 2026-12-05): a recurring visitor's question is asked by a body wearing their own entry, with or
      // without a table (the pilot's is the sixth question: no table is left for it).
      const own = recurringEntry(choice.speaker)
      if (own && b.cast.id !== own.id) {
        b.dress(own)
        b.cast = { ...b.cast, name: guestTitle(choice) }
      }
      // No free asking table (a sixth question): the guest keeps their group and their marker.
      const k = [...Array(RECEPTION_ASK.length).keys()].find((i) => !this.usedAsk.has(i))
      if (k === undefined) continue
      const { table, spot } = RECEPTION_ASK[k]
      this.askerAt.set(id, k)
      this.usedAsk.add(k)
      this.tableOf.set(id, RECEPTION_TABLES.indexOf(table))
      b.cast = { ...b.cast, name: guestTitle(choice) }
      this.place(b, spot, true)
      b.reschedule([spotStop(spot[0], spot[1], FOREVER, [table.x, table.z])])
    }
  }

  /** One fixed step: groups and askers settle, askers turn to him, the murmur follows, the empty hall goes to the street. */
  step(dt: number, walker: { x: number; y: number; z: number }): void {
    if (!this.active) return
    this.age += dt
    this.him = walker
    if (!this.dismissed) this.settle()
    for (const [id, k] of this.askerAt) {
      const b = this.o.crowd.pawns.find((p) => p.id === id)
      if (!b || b.state !== 'dwell') continue
      const dx = walker.x - b.walker.position.x
      const dz = walker.z - b.walker.position.z
      const d = Math.hypot(dx, dz)
      if (Math.abs(b.walker.feetY - walker.y) < 1 && d <= ASKER_FACE_M) {
        const h = b.walker.heading
        if (d > 0.3 && Math.acos(Math.max(-1, Math.min(1, (h.x * dx + h.z * dz) / d))) > FACE_TURN_RAD) b.face(walker.x, walker.z)
        this.facingHim.add(id)
      } else if (this.facingHim.delete(id)) {
        const t = RECEPTION_ASK[k].table
        b.face(t.x, t.z)
      }
    }
    // Review 2026-12-04 finding 4: after the dismiss a guest whose route failed (`lost`) is walked out, as at the Zoo.
    if (this.dismissed) for (const b of this.o.crowd.pawns.filter((q) => q.archetype.id === 'visitor' && q.state === 'lost')) this.o.crowd.remove?.(b)
    const n = this.visitors().length
    const share = Math.max(MURMUR.min, Math.min(MURMUR.max, MURMUR.base + MURMUR.step * this.moodStep))
    const level = Math.min(1, n / MURMUR.fullAt) * share * (this.dismissed ? MURMUR.afterDismiss : 1)
    if (Math.abs(level - this.murmurAt) > 0.04) {
      this.murmurAt = level
      this.o.hall?.((h) => h.murmur(level, 2))
    }
    if (this.dismissed && n === 0 && this.moodOn) {
      this.toStreet(EMPTY_RAMP_S)
      this.o.story.say('the last guest has gone: the evening light goes back to the street')
    }
  }

  /** A question opened with this body: it turns to him and he to it. */
  asked(npcId: string): void {
    if (!this.active) return
    const b = this.o.crowd.pawns.find((p) => p.id === npcId)
    if (!b) return
    b.face(this.him.x, this.him.z)
    this.o.turnHim?.(b.walker.position.x, b.walker.position.z)
  }

  /** His answer lands: the asker reacts by the reply, the guests near by look at him, the murmur steps. */
  answered(npcId: string, picked: Reply): void {
    if (!this.active) return
    const b = this.o.crowd.pawns.find((p) => p.id === npcId)
    const k = this.askerAt.get(npcId)
    this.askerAt.delete(npcId)
    this.facingHim.delete(npcId)
    this.moodStep += picked.mood ?? 0
    this.murmurAt = -1
    if (!b) return
    const [x, , z] = b.feet
    const table = k !== undefined ? RECEPTION_ASK[k].table : RECEPTION_TABLES[this.tableOf.get(npcId) ?? 0]
    const him: [number, number] = [this.him.x, this.him.z]
    // After the dismiss (a last look still running), the reaction plays and then they go, as everyone else does.
    const after: Stop[] = this.dismissed ? [{ leave: true }] : []
    const atTable = spotStop(x, z, this.dismissed ? [1, 1] : FOREVER, [table.x, table.z])
    if (picked.stance === 'expected') {
      b.bow()
      b.reschedule([spotStop(x, z, [NOD_S, NOD_S], him), atTable, ...after])
    } else if (picked.stance === 'himself') {
      // Away from him, then round to the far side of the table: back into the group.
      const away: [number, number] = [2 * x - this.him.x, 2 * z - this.him.z]
      const far: [number, number] = [2 * table.x - x, 2 * table.z - z]
      b.reschedule([spotStop(x, z, [LOOK_AWAY_S, LOOK_AWAY_S], away), spotStop(far[0], far[1], this.dismissed ? [1, 1] : FOREVER, [table.x, table.z]), ...after])
    } else b.reschedule([atTable, ...after])
    for (const o of this.visitors()) {
      if (o === b || o.state !== 'dwell' || this.askerAt.has(o.id)) continue
      if (Math.hypot(o.walker.position.x - x, o.walker.position.z - z) <= NEAR_LOOK_M) o.face(this.him.x, this.him.z)
    }
    this.o.story.say(`the ${picked.stance} reply lands: ${picked.stance === 'expected' ? 'a nod' : picked.stance === 'himself' ? 'they look away' : 'they turn back to their table'}`)
  }

  /** The dismiss button's yes: the cap lights; table by table, after a last look at him, the guests go. */
  dismiss(): void {
    this.dismissed = true
    this.o.lightButton?.(true)
    this.murmurAt = -1
    const start = EPISODE_START.Reception.feet
    // Nearest his start first: he sees the first groups go.
    const tables = [...new Set(this.tableOf.values())].sort(
      (a, b) => Math.hypot(RECEPTION_TABLES[a].x - start[0], RECEPTION_TABLES[a].z - start[2]) - Math.hypot(RECEPTION_TABLES[b].x - start[0], RECEPTION_TABLES[b].z - start[2]),
    )
    const rank = new Map(tables.map((t, i) => [t, i]))
    for (const b of this.visitors()) {
      const r = rank.get(this.tableOf.get(b.id) ?? -1) ?? tables.length
      if (b.state !== 'dwell') {
        b.reschedule([{ leave: true }])
        continue
      }
      const wait = r * STAGGER_S + this.rnd() * 1
      const look = LAST_LOOK_S[0] + (LAST_LOOK_S[1] - LAST_LOOK_S[0]) * this.rnd()
      b.reschedule([{ volume: b.volume ?? 'atrium-hall', at: b.feet, dwell: [wait + look, wait + look], face: [this.him.x, this.him.z] }, { leave: true }])
    }
    this.askerAt.clear()
    this.facingHim.clear()
  }

  private toStreet(rampS: number): void {
    this.moodOn = false
    this.o.mood?.()?.set('street', rampS)
    this.o.hall?.((h) => h.murmur(0, 1.5))
  }
}

/** The scene's half of the Reception's options: the light is the layer's mood rig, the cap a dressing box, his turn a teleport in place. */
export function receptionStageHooks(
  layer: Pick<StationLayer, 'venue' | 'mood' | 'walker' | 'teleport'>,
  o: Pick<ReceptionDayOptions, 'hall'>,
): Pick<ReceptionDayOptions, 'mood' | 'lightButton' | 'turnHim' | 'hall'> {
  return {
    ...o,
    mood: () => layer.mood,
    lightButton: (lit) => layer.venue.paintBox('reception', RECEPTION_BUTTON_CAP, paint(lit ? 'reception.button.lit' : 'button.cap')),
    turnHim: (x, z) => {
      const w = layer.walker
      const dx = x - w.position.x
      const dz = z - w.position.z
      const d = Math.hypot(dx, dz)
      if (d <= 0.2) return
      // Turned past the asker (to his right, +x toward +z), so the asker shows at his left shoulder: in the pane at 0.4 rad
      // the Critic's tag sat left of him. The teleport snaps the camera: the question opens on a cut.
      const c = Math.cos(TURN_PAST_RAD)
      const s = Math.sin(TURN_PAST_RAD)
      const hx = dx / d
      const hz = dz / d
      layer.teleport([w.position.x, w.feetY, w.position.z], [hx * c - hz * s, 0, hx * s + hz * c])
    },
  }
}
