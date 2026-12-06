/**
 * The Zoo morning (M4.6c, moved out of `StationModule`). Owner 2026-12-02: the public streams in through the lift to the
 * top floor and out again; the button inside the walls stops the arrivals; once the last guest has left the walls roll
 * down into the floor and the Zoo ends. The visitors drop things into the enclosure; walking onto one finds it.
 * The drop meshes stay in the scene until E2 (they read `drops.items`).
 *
 * Scene pass 2026-12-04 (owner picks S-A, L-A, T-A; `docs/research/zoo-assessment-2026-12-04.md`):
 *  - a first crowd is already at the glass when the Zoo starts (`SEED_VISITORS`), so the first frame has watchers;
 *  - visitors who stop (at the glass, on the balcony, on the terrace) turn to face him, and turn again as he moves;
 *  - the exhibit light (`zoo.exhibit`) comes up over the core; the hall's murmur follows the visitors in;
 *  - the Zoo's barks reach him through the glass (`BARK_REACH_M`) under the talk's cooldowns;
 *  - the button lights on yes, the murmur drops a step, and each visitor leaves after a short last look
 *    (`LAST_LOOK_S`) instead of finishing a round of up to three stops;
 *  - the walls sink over `WALLS_SINK_S` with a rumble while the light eases back to the street; the street's furniture
 *    then rises out of the floor (`STREET_RISE_S`) instead of appearing round him.
 */
import { ZooStream, glassSpot, zooVisitPlan } from '@/episodes/dayCycle'
import { ZooDrops } from '@/episodes/zooDrops'
import type { HallSound } from '@/episodes/hallSound'
import type { MoodId } from '@/render/episodeMood'
import { ZOO_BUTTON_CAP, ZOO_CORE } from '@/station/venueDressings'
import { paint } from '@/render/palette'
import { deckFloorY } from '@/station/sectorLayout'
import type { StationCrowd } from '@/station/npc/crowd'
import type { StationLayer } from '@/station/StationLayer'
import type { StoryLog } from './storyLog'

/** How long the Zoo's walls take to roll into the floor, s `[proposal]` (T-A: 4 → 6, with a rumble). */
export const WALLS_SINK_S = 6
/** Visitors already at the glass when the Zoo starts (T-A): a third of the stream's cap `[proposal]`. */
export const SEED_VISITORS = 12
/** A dwelling visitor turns to him once he is this far off their facing, rad (S-A) `[proposal]`. */
export const FACE_TURN_RAD = 0.5
/** A visitor on his deck barks to him through the glass within this distance, m (T-A) `[proposal]`. */
export const BARK_REACH_M = 4.5
/**
 * Q90 (owner 2026-12-05): the pilot stays at the glass while he stands within this distance on the glass's deck, m, so
 * the thread's dwell (`PILOT_DWELL_S`) is reachable on purpose; each step tops his stop up to `PILOT_HOLD_S` `[proposal]`.
 */
export const PILOT_STAY_M = 4.5
export const PILOT_HOLD_S = 2
/** After the button, each visitor takes one last look of this long (s) and leaves (T-A) `[proposal]`. */
export const LAST_LOOK_S: [number, number] = [2, 12]
/** The street's furniture rises out of the floor over this long after the walls are down, s (T-A) `[proposal]`. */
export const STREET_RISE_S = 2.5
/** How deep the street's furniture starts, m (its lamps' tops are at 4.25 m). */
export const STREET_DEPTH = 4.4
/** The exhibit light's ramp at the Zoo's start, s. */
export const EXHIBIT_RAMP_S = 3
/** The murmur at the cap's worth of visitors in; after the button it drops to this share (T-A) `[proposal]`. */
export const MURMUR_FULL_AT = 24
export const MURMUR_AFTER_BUTTON = 0.55

const Y1 = deckFloorY(1)

type Pawn = StationCrowd['pawns'][number]

export interface ZooDayOptions {
  crowd: Pick<StationCrowd, 'pawns' | 'spawnCrowd' | 'remove' | 'nav'>
  story: StoryLog
  /** The episode running now (the director's current), if any. */
  episode(): string | undefined
  /** End the Zoo (the director's `complete`). */
  complete(): void
  /** Sink the Zoo dressing's walls to this depth, m. */
  sinkWalls(depth: number): void
  /** Sink the street dressing to this depth, m (its rise after the walls). */
  sinkStreet?(depth: number): void
  /** The station's light and haze (`StationLayer.mood`); absent in tests. */
  mood?(): { set(id: MoodId, rampS?: number): void } | undefined
  /** Run on the hall's sound, made on first use (shared with the Concert); absent in tests. */
  hall?(fn: (h: HallSound) => void): void
  /** A body's ambient bark (`PhaseTalk.ambient`: cooldowns apply). */
  bark?(npcId: string): void
  /** Light (or put out) the button's cap. */
  lightButton?(lit: boolean): void
  /** A line on screen (the bark toast). */
  show?(speaker: string, text: string): void
}

export class ZooDay {
  readonly stream: ZooStream
  readonly drops = new ZooDrops()
  /** Zoo visitors removed because their route failed (should stay 0). */
  walkedOut = 0
  /** A found drop, by kind (O91: inspected in the dialog panel; set by `EpisodeFlow`). Unset: a "Found" toast. */
  onFound?: (kind: string) => void
  /** Seconds into the walls' roll-down, or null when they are not moving. */
  wallsSink: number | null = null
  /** Seconds into the street's rise after the walls, or null. */
  streetRise: number | null = null
  /** The murmur's level last asked for (−1: none yet). */
  private murmurAt = -1
  /** The Zoo set the light: the break puts the street back if the walls did not. */
  private moodOn = false

  constructor(private readonly o: ZooDayOptions) {
    const { crowd } = o
    const stream: ZooStream = new ZooStream({
      spawn: (n) => this.spawn(n),
      // Only visitors count (owner 2026-12-02): staff and guards stay. Once arrivals stop, a visitor whose route has
      // failed (`lost`) is walked out rather than holding the walls up for ever; the HUD counts them.
      visitors: () => {
        if (!stream.arriving) for (const b of crowd.pawns.filter((q) => q.archetype.id === 'visitor' && q.state === 'lost')) {
          crowd.remove(b)
          this.walkedOut++
        }
        return crowd.pawns.filter((b) => b.archetype.id === 'visitor').length
      },
      // The last visitor has left: the walls roll down into the floor, then the Zoo ends and he is free (owner 2026-12-02).
      onCleared: () => {
        this.wallsSink = 0
        this.o.mood?.()?.set('street', WALLS_SINK_S)
        this.o.hall?.((h) => (h.murmur(0, 1.5), h.rumble?.(WALLS_SINK_S)))
        o.story.say('the last visitor has left: the walls roll down')
      },
    })
    this.stream = stream
  }

  /** `n` arrivals from the spawn room on the funnel's round (the stream's batches). */
  private spawn(n: number): Pawn[] {
    return this.o.crowd.spawnCrowd('spawn-room', [n, n], { mix: { visitor: 1 }, zones: ['floor'], access: ['obs-deck'], schedule: () => zooVisitPlan(), loop: false })
  }

  /**
   * An episode started. The Zoo: the stream and the drops begin, a first crowd stands at the glass, the exhibit light
   * comes up, and the core is closed to the NPC grid first, so nobody's route crosses the walls (who stays through the
   * Zoo: the personnel, placed per phase, and the guards on shift). Any other episode opens the core again. (Before M4
   * the Zoo set the same block twice in two handlers; one set now.)
   */
  episodeStarted(episode: string): void {
    const o = ZOO_CORE.half + ZOO_CORE.wall
    this.o.crowd.nav.setBlock('zoo-walls', 1, episode === 'Zoo' ? { x0: -o, x1: o, z0: -o, z1: o } : null)
    // A rise cut short by the next episode puts the street back at the floor (never left underground).
    if (this.streetRise !== null) this.o.sinkStreet?.(0)
    this.streetRise = null
    if (episode !== 'Zoo') return void this.drops.clear() // the Zoo's litter is swept before the next day (playtest C1)
    this.stream.begin()
    this.walkedOut = 0
    this.drops.begin()
    this.murmurAt = -1
    this.o.lightButton?.(false)
    this.seed()
    this.moodOn = true
    this.o.mood?.()?.set('zoo.exhibit', EXHIBIT_RAMP_S)
  }

  /** The first crowd (T-A): arrivals placed straight at the glass, on the funnel's round from there. */
  private seed(): void {
    const got = this.spawn(SEED_VISITORS)
    for (const b of got) {
      const plan = zooVisitPlan()
      const [x, y, z] = glassSpot()
      plan[0] = { volume: 'atrium-hall', at: [x, y, z], dwell: [8, 30] }
      b.walker.placeAt({ x, y, z })
      b.reschedule(plan)
    }
    this.stream.arrived += got.length
    if (got.length) this.o.story.say(`the public is already at the glass: ${got.length} visitors`)
  }

  episodeEnded(): void {
    this.stream.stop()
    this.drops.stop()
  }

  /** The break puts the hall back: the visitors' paths may cross the core again; the light is the street's. */
  breakStarted(): void {
    this.o.crowd.nav.setBlock('zoo-walls', 1, null)
    if (this.moodOn && this.wallsSink === null && this.streetRise === null) {
      this.o.mood?.()?.set('street', 2)
      this.o.hall?.((h) => h.murmur(0, 1.5))
    }
    this.moodOn = false
  }

  /** The button inside the walls: no more visitors come in; the cap lights; everyone in takes a last look and goes. */
  stopArrivals(): void {
    this.stream.stopArrivals()
    this.o.lightButton?.(true)
    for (const b of this.o.crowd.pawns) {
      if (b.archetype.id !== 'visitor') continue
      if (b.state === 'dwell') b.reschedule([{ volume: b.volume ?? 'atrium-hall', at: b.feet, dwell: LAST_LOOK_S }, { leave: true }])
      else b.reschedule([{ leave: true }])
    }
    this.murmurAt = -1 // re-level at the lower share on the next step
  }

  /** One fixed step of the public: the stream keeps pace with the sped-up crowd; watchers face him, murmur, bark, drop. */
  stepPublic(dt: number, crowdSpeed: number, walker: { x: number; y: number; z: number }): void {
    this.stream.update(dt * crowdSpeed)
    const visitors = this.o.crowd.pawns.filter((b) => b.archetype.id === 'visitor')
    const dwelling = visitors.filter((b) => b.state === 'dwell')
    if (this.stream.active) {
      for (const b of dwelling) {
        const h = b.walker.heading
        const dx = walker.x - b.walker.position.x
        const dz = walker.z - b.walker.position.z
        const d = Math.hypot(dx, dz)
        if (d > 0.5 && Math.acos(Math.max(-1, Math.min(1, (h.x * dx + h.z * dz) / d))) > FACE_TURN_RAD) b.face(walker.x, walker.z)
        if (this.o.bark && Math.abs(b.walker.feetY - walker.y) < 1 && d <= BARK_REACH_M) this.o.bark(b.id)
        if (this.stream.arriving && b.cast?.id === 'pilot' && Math.abs(b.walker.feetY - walker.y) < 1 && d <= PILOT_STAY_M) b.holdDwell(PILOT_HOLD_S)
      }
      const level = Math.min(1, visitors.length / MURMUR_FULL_AT) * (this.stream.arriving ? 1 : MURMUR_AFTER_BUTTON)
      if (Math.abs(level - this.murmurAt) > 0.08) {
        this.murmurAt = level
        this.o.hall?.((h) => h.murmur(level, 2))
      }
    }
    const watchers = dwelling.map((b) => ({ id: b.id, x: b.walker.position.x, y: b.walker.feetY, z: b.walker.position.z }))
    for (const f of this.drops.step(dt * crowdSpeed, watchers, walker)) {
      this.o.story.say(`found ${f.kind.label}`)
      if (this.onFound) this.onFound(f.kind.id)
      else this.o.show?.('Found', f.kind.label)
    }
  }

  /** One fixed step of the walls: they sink over `WALLS_SINK_S`, then the Zoo ends; outside the Zoo they stop. Then the street rises. */
  stepWalls(dt: number): void {
    if (this.wallsSink !== null && this.o.episode() === 'Zoo') {
      this.wallsSink += dt
      const f = Math.min(1, this.wallsSink / WALLS_SINK_S)
      this.o.sinkWalls(f * (ZOO_CORE.height + 0.2))
      if (f >= 1) {
        this.wallsSink = null
        this.moodOn = false
        // The street is drawn below the floor before it is worn, so it never shows at full height round him.
        if (this.o.sinkStreet) (this.o.sinkStreet(STREET_DEPTH), (this.streetRise = 0))
        this.o.complete() // the break puts the hall back (walls gone, colliders too)
      }
      return
    }
    if (this.wallsSink !== null) this.wallsSink = null
    if (this.streetRise !== null) {
      this.streetRise += dt
      const f = Math.min(1, this.streetRise / STREET_RISE_S)
      this.o.sinkStreet?.((1 - f) * STREET_DEPTH)
      if (f >= 1) this.streetRise = null
    }
  }

  /** Unmount: the stream stops. */
  stop(): void {
    this.stream.stop()
  }
}

/**
 * The scene's half of the Zoo's options (scene pass 2026-12-04): the walls and the street sink in the venue layer, the
 * light is the layer's mood rig, the button's cap is a dressing box; sound, barks and the toast come from the scene.
 */
export function zooStageHooks(
  layer: Pick<StationLayer, 'venue' | 'mood'>,
  o: Pick<ZooDayOptions, 'hall' | 'bark' | 'show'>,
): Pick<ZooDayOptions, 'sinkWalls' | 'sinkStreet' | 'mood' | 'lightButton' | 'hall' | 'bark' | 'show'> {
  return {
    ...o,
    sinkWalls: (depth) => layer.venue.sinkDressing('zoo', depth),
    sinkStreet: (depth) => layer.venue.sinkDressing('street', depth),
    mood: () => layer.mood,
    lightButton: (lit) => layer.venue.paintBox('zoo', ZOO_BUTTON_CAP, paint(lit ? 'zoo.button.lit' : 'button.cap')),
  }
}
