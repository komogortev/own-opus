/**
 * The day cycle between and inside episodes (owner 2026-12-02):
 *  - a break has no clock: he roams until he goes to bed and confirms sleep; the next morning is the next episode;
 *  - the Zoo morning: he wakes inside the walls, visitors stream in by the lift, watch from the top floor and leave
 *    the station; a button inside the walls stops the arrivals, and once the last guest has left the walls come down
 *    and he roams until the next sleep.
 *
 * Headless: `PromptPoints` (places that ask a yes/no question through the choice dialog when he walks up) and
 * `ZooStream` (the arrivals, their stop and the "cleared" moment). The scene owns the bodies and the dialog.
 */
import type { ChoicePresentedPayload } from '@/narrative/engine/types'
import type { SectorBox } from '@/station/sectorLayout'
import { deckFloorY } from '@/station/sectorLayout'
import { QUARTERS_BED, QUARTERS_BED_AT, QUARTERS_BED_REACH } from '@/station/quarters'
import { RECEPTION_BUTTON, STAGE_PLINTH, STAGE_Y, ZOO_BUTTON, ZOO_CORE, ZOO_FRAME } from '@/station/venueDressings'
import type { Stop } from '@/station/npc/NpcPawn'
import { paint } from '@/render/palette'
import { TALK_REACH_M } from './interact'
import { ZOO_NOTE } from '@/narrative/content/items'
import { ItemInspect } from './itemInspect'

const Y1 = deckFloorY(1)
const Y2 = deckFloorY(2)

// ─── Places ──────────────────────────────────────────────────────────────────

/** His bed (room 201): the box lives in the station layer (`station/quarters.ts`, scene detail grade slice 2). */
export { QUARTERS_BED }
const BED = QUARTERS_BED_AT


export interface PromptPoint {
  id: string
  /** Feet height of the deck it stands on (he must be on that deck). */
  y: number
  x: number
  z: number
  /** In reach within this distance (m): the interact key asks the question. */
  r: number
  speaker: string
  prompt: string
  /** Set: a marker floats this high over the point while it is live, seen from afar (the Zoo's and the Reception's buttons, passes T-A). */
  mark?: number
  /**
   * An item attached to the point (O90, the Zoo button's note): until he has read it, interact shows it (`ItemInspect`)
   * and the point asks nothing; `noteLabel` is the hint meanwhile.
   */
  note?: string
  noteLabel?: string
}

export type PromptId = 'bed' | 'zoo-button' | 'dismiss' | 'cassette'

export const PROMPT_POINTS: Readonly<Record<PromptId, PromptPoint>> = {
  bed: { id: 'bed', y: Y2, x: BED.x, z: BED.z, r: QUARTERS_BED_REACH, speaker: 'Bed', prompt: 'Go to sleep?' },
  // R3 fix 3: the buttons answer from the people's reach (playtest 2026-12-03: stopped in front of them at 1.82 m and
  // 1.52 m, r = 1.5 m said "nothing in reach" while people answer from 2.5 m). The bed and the cassette keep theirs:
  // the cassette's reaches the Concert start, where the host's word still wins while she has one (`personnel.ts`).
  'zoo-button': { id: 'zoo-button', y: Y1, x: ZOO_BUTTON.x, z: ZOO_BUTTON.z, r: TALK_REACH_M, speaker: 'Button', prompt: 'Stop visitors arriving?', mark: 1.75, note: ZOO_NOTE, noteLabel: 'Read the note on the button' },
  dismiss: { id: 'dismiss', y: Y1, x: RECEPTION_BUTTON.x, z: RECEPTION_BUTTON.z, r: TALK_REACH_M, speaker: 'Button', prompt: 'Ask the guests to leave?', mark: 1.75 },
  cassette: { id: 'cassette', y: STAGE_Y, x: STAGE_PLINTH.x, z: STAGE_PLINTH.z, r: 1.6, speaker: 'Cassette player', prompt: 'Play the cassette?' },
}

/** Which places ask, per episode (owner 2026-12-02): the Reception is a decorated roam, so the bed works there too. */
export const LIVE_POINTS: Readonly<Record<string, PromptId[]>> = {
  Zoo: ['zoo-button'],
  Reception: ['bed', 'dismiss'],
  Concert: ['cassette'],
}

/** Where the live points that carry a marker want it (`PromptPoint.mark`), x/y/z. */
export function pointMarks(live: readonly string[], points: Readonly<Record<string, PromptPoint>> = PROMPT_POINTS): [number, number, number][] {
  return live.flatMap((id) => {
    const q = points[id]
    return q?.mark ? [[q.x, q.y + q.mark, q.z] as [number, number, number]] : []
  })
}

export const POINT_PREFIX = 'pt:'

export interface PromptPointsOptions {
  present: (p: ChoicePresentedPayload) => void
  onYes: (id: string) => void
  points?: Readonly<Record<string, PromptPoint>>
  /** Items (O90 O91): the points' notes and anything else inspected; default: its own, shown through `present`. */
  items?: ItemInspect
}

export class PromptPoints {
  private readonly live = new Set<string>()
  private reachNow?: PromptPoint & { d: number }
  private readonly points: Readonly<Record<string, PromptPoint>>
  /** What he inspects in the dialog panel (O91): the points' notes and the Zoo's drops (`EpisodeFlow`). */
  readonly items: ItemInspect

  constructor(private readonly o: PromptPointsOptions) {
    this.points = o.points ?? PROMPT_POINTS
    this.items = o.items ?? new ItemInspect({ present: o.present })
  }

  /** Which points ask now (others stay silent). */
  setLive(ids: readonly string[]): void {
    this.live.clear()
    this.reachNow = undefined
    for (const id of ids) if (this.points[id]) this.live.add(id)
  }

  get liveIds(): string[] {
    return [...this.live]
  }

  /** The live point he stands within reach of now (the nearest), or undefined. */
  get reach(): (PromptPoint & { d: number }) | undefined {
    return this.reachNow
  }

  /**
   * His feet position, every frame: finds the point in reach. Nothing is asked here (owner 2026-12-03: dialogs and
   * buttons open on the interact key, not on proximity); `trigger()` asks.
   */
  update(p: { x: number; y: number; z: number }): void {
    let best: (PromptPoint & { d: number }) | undefined
    for (const id of this.live) {
      const pt = this.points[id]
      const d = Math.hypot(p.x - pt.x, p.z - pt.z)
      if (Math.abs(p.y - pt.y) < 1.5 && d <= pt.r && (!best || d < best.d)) best = { ...pt, d, ...(this.unread(pt) ? { prompt: pt.noteLabel ?? 'Read the note' } : {}) }
    }
    this.reachNow = best
  }

  /** He pressed interact: the point in reach asks its question. True when one was asked. */
  trigger(): boolean {
    const pt = this.reachNow
    if (!pt) return false
    const base = this.points[pt.id]
    if (this.unread(base)) return this.items.inspect(base.note!)
    this.o.present({ choiceId: `${POINT_PREFIX}${pt.id}`, speakerId: pt.speaker, prompt: pt.prompt, options: [{ index: 0, text: 'Yes' }, { index: 1, text: 'No' }] })
    return true
  }

  /** The dialog answered a `pt:` (or an `item:`) choice; true when it was one of ours. */
  answer(choiceId: string, option: number): boolean {
    if (this.items.answer(choiceId, option)) return true
    if (!choiceId.startsWith(POINT_PREFIX)) return false
    const id = choiceId.slice(POINT_PREFIX.length)
    if (option === 0 && this.live.has(id) && !this.unread(this.points[id])) this.o.onYes(id)
    return true
  }

  /** The point carries a note he has not read yet (O90): it is inactive until he has. */
  private unread(pt: PromptPoint | undefined): boolean {
    return !!pt?.note && !this.items.isRead(pt.note)
  }
}

// ─── The Zoo's visitor stream ────────────────────────────────────────────────

export interface ZooStreamOptions {
  /** Bring `n` visitors in (the scene: spawn-room arrivals whose round is the top floor, then leaving). */
  spawn: (n: number) => void
  /** Visitors in the station now. */
  visitors: () => number
  /** Arrivals stopped and the last visitor left (the scene: end the Zoo, the walls come down). */
  onCleared: () => void
  /** A batch every this many seconds `[proposal]`. */
  everyS?: number
  batch?: number
  /** No new batch while this many are in `[proposal]` (the Zoo's headcount, 27–44). */
  cap?: number
}

export class ZooStream {
  active = false
  arriving = false
  arrived = 0
  private nextIn = 0
  private cleared = false
  private readonly everyS: number
  private readonly batch: number
  private readonly cap: number

  constructor(private readonly o: ZooStreamOptions) {
    this.everyS = o.everyS ?? 8
    this.batch = o.batch ?? 3
    this.cap = o.cap ?? 36
  }

  begin(): void {
    this.active = true
    this.arriving = true
    this.arrived = 0
    this.nextIn = 0
    this.cleared = false
  }

  /** The button: no one else comes in. */
  stopArrivals(): void {
    this.arriving = false
  }

  stop(): void {
    this.active = false
    this.arriving = false
  }

  update(dt: number): void {
    if (!this.active || this.cleared) return
    if (this.arriving) {
      this.nextIn -= dt
      if (this.nextIn <= 0) {
        this.nextIn = this.everyS
        const n = Math.min(this.batch, this.cap - this.o.visitors())
        if (n > 0) {
          this.o.spawn(n)
          this.arrived += n
        }
      }
      return
    }
    if (this.o.visitors() === 0) {
      this.cleared = true
      this.active = false
      this.o.onCleared()
    }
  }
}

// ─── A Zoo visitor's round ───────────────────────────────────────────────────

/**
 * The funnel (owner 2026-12-02, with the glass walls): every arrival comes up to the glass on deck 1 and looks; some
 * leave, the rest climb to the deck 2 balcony; some of those leave, the few left move up to the terrace (deck 3).
 * Shares and dwell times `[proposal]`.
 */
export const ZOO_FUNNEL = { leaveAfterGlass: 0.4, leaveAfterBalcony: 0.5, glassDwell: [15, 35] as [number, number], balconyDwell: [15, 35] as [number, number], terraceDwell: [25, 50] as [number, number] }

/** A point on the hall floor just outside the glass, `gap` m from it, on a random side: behind the floor line (Zoo pass S-A). */
export function glassSpot(rnd: () => number = Math.random, gap = ZOO_FRAME.lineGap + ZOO_FRAME.line + 0.4): [number, number, number] {
  const o = ZOO_GLASS_OUTER + gap
  const along = (rnd() * 2 - 1) * (ZOO_GLASS_OUTER - 1.5)
  const side = Math.floor(rnd() * 4) % 4
  const [x, z] = side === 0 ? [along, o] : side === 1 ? [along, -o] : side === 2 ? [o, along] : [-o, along]
  return [x, Y1, z]
}
const ZOO_GLASS_OUTER = ZOO_CORE.half + ZOO_CORE.wall

export function zooVisitPlan(rnd: () => number = Math.random): Stop[] {
  const f = ZOO_FUNNEL
  const plan: Stop[] = [{ volume: 'atrium-hall', at: glassSpot(rnd), dwell: f.glassDwell }]
  if (rnd() < f.leaveAfterGlass) return [...plan, { leave: true }]
  plan.push({ volume: 'street-d2', zone: ['gallery'], dwell: f.balconyDwell })
  if (rnd() < f.leaveAfterBalcony) return [...plan, { leave: true }]
  return [...plan, { volume: 'obs-deck', zone: ['gallery'], dwell: f.terraceDwell }, { leave: true }]
}
