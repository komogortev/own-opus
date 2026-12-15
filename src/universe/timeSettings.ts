/**
 * Settings → Time (owner 2026-12-03, scope A of `docs/UNIVERSE-TIMINGS.md`): the time pace of the universe clock and
 * the dev crowd speed, persisted in localStorage like the key bindings and read live by the Station scene.
 *
 * - `timeScale`: universe seconds per real second (orbit, sunlight, station clock together). ×1 is today's pace.
 *   Dev builds also offer `DEV_TIME_SCALES` (Q113, owner 2026-12-05: "Yes, add them"): ×16 and ×64 to watch laps, a
 *   planet day and the Moon move; a release build refuses them (and a stored dev pace drops the stored map there).
 * - `crowdSpeed`: NPC + lift steps per step (dev, owner 2026-12-02 "speed up visitors for the dev cycle"). `null` =
 *   the build's default (dev ×4, release ×1). F still toggles it for the session without saving.
 * - `grade`: the scale profile (owner 2026-12-03: toy now, pseudo-real the max for now, real later). Only an
 *   available profile is accepted, so today only toy (`profiles.ts`).
 * - `combo`: the grade's universe combination (owner 2026-12-07, `combinations.ts`: Toy T2 day 2 h default, T3 day 1 h).
 *   `null` = the grade's default; a combination the grade does not offer is refused. It is kept across a grade change
 *   and applies only while its grade is picked.
 * - `tier`: the travel tier, Earth → Moon one-way 1 / 5 / 10 min (owner 2026-12-07; `TRAVEL_TIER_S`). The Moon's distance
 *   follows it on toy (`withMoonTier`); the speed session's ship caps read it too. Default `adult` (5 min) `[assumed]`.
 * Only overrides are stored; a stored value outside the lists drops the stored map (defaults win).
 */
import type { BindingStorage } from '@/input/keyBindings'
import { profileFor, type ScaleGrade } from './profiles'
import { COMBINATIONS, comboSelectable } from './combinations'
import { TRAVEL_TIERS, type TravelTier } from './distance'

export const TIME_SCALES = [0.25, 0.5, 1, 2, 4] as const
/** Dev-only paces (Q113): at ×64 the toy planet day (≈ 2 h at ×1) passes in under 2 min. */
export const DEV_TIME_SCALES = [16, 64] as const
export const CROWD_SPEEDS = [1, 2, 4] as const
export const TIME_STORAGE_KEY = 'universe.time.v1'

/** The dev crowd speed a build starts with when the player has not set one. */
export const crowdSpeedDefault = (dev: boolean): number => (dev ? 4 : 1)

export interface TimeValues {
  timeScale: number
  /** null = the build's default. */
  crowdSpeed: number | null
  grade: ScaleGrade
  /** null = the grade's default combination. */
  combo: string | null
  tier: TravelTier
}

const DEFAULTS: TimeValues = { timeScale: 1, crowdSpeed: null, grade: 'toy', combo: null, tier: 'adult' }
const tierKnown = (t: unknown): t is TravelTier => (TRAVEL_TIERS as readonly unknown[]).includes(t)

/** A combination some available grade offers (stored values are checked against this). */
const comboKnown = (id: unknown): id is string => COMBINATIONS.some((c) => c.id === id && comboSelectable(c.grade, id))

/** A grade the player may pick: it has a profile and the owner made it available. */
export const gradeSelectable = (g: unknown): g is ScaleGrade => typeof g === 'string' && !!profileFor(g as ScaleGrade)?.available

export class TimeSettings {
  private v: TimeValues = { ...DEFAULTS }
  private readonly listeners = new Set<() => void>()

  constructor(private readonly storage?: BindingStorage, private readonly dev = false) {
    this.load()
  }

  /** The paces this build offers: the release list, and in dev builds `DEV_TIME_SCALES` after it. */
  paces(): readonly number[] {
    return this.dev ? [...TIME_SCALES, ...DEV_TIME_SCALES] : TIME_SCALES
  }

  get(): Readonly<TimeValues> {
    return { ...this.v }
  }

  /** The crowd speed in force: the player's, else the build default. */
  crowdSpeed(): number {
    return this.v.crowdSpeed ?? crowdSpeedDefault(this.dev)
  }

  /** Sets one or both; a value outside its list is refused (returns false, nothing changes). */
  set(p: Partial<TimeValues>): boolean {
    if (p.timeScale !== undefined && !this.paces().includes(p.timeScale)) return false
    if (p.crowdSpeed !== undefined && p.crowdSpeed !== null && !(CROWD_SPEEDS as readonly number[]).includes(p.crowdSpeed)) return false
    if (p.grade !== undefined && !gradeSelectable(p.grade)) return false
    if (p.combo !== undefined && p.combo !== null && !comboSelectable(p.grade ?? this.v.grade, p.combo)) return false
    if (p.tier !== undefined && !tierKnown(p.tier)) return false
    this.v = { ...this.v, ...p }
    this.save()
    return true
  }

  reset(): void {
    this.v = { ...DEFAULTS }
    try {
      this.storage?.removeItem(TIME_STORAGE_KEY)
    } catch {
      // blocked storage: defaults still hold for this page
    }
    this.emit()
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  private save(): void {
    const over: Partial<TimeValues> = {}
    if (this.v.timeScale !== DEFAULTS.timeScale) over.timeScale = this.v.timeScale
    if (this.v.crowdSpeed !== DEFAULTS.crowdSpeed) over.crowdSpeed = this.v.crowdSpeed
    if (this.v.grade !== DEFAULTS.grade) over.grade = this.v.grade
    if (this.v.combo !== DEFAULTS.combo) over.combo = this.v.combo
    if (this.v.tier !== DEFAULTS.tier) over.tier = this.v.tier
    try {
      this.storage?.setItem(TIME_STORAGE_KEY, JSON.stringify(over))
    } catch {
      // storage full or blocked: the value still holds for this page
    }
    this.emit()
  }

  private load(): void {
    let raw: string | null = null
    try {
      raw = this.storage?.getItem(TIME_STORAGE_KEY) ?? null
    } catch {
      return
    }
    if (!raw) return
    try {
      const o = JSON.parse(raw) as Record<string, unknown>
      const next: TimeValues = { ...DEFAULTS }
      for (const [k, val] of Object.entries(o)) {
        if (k === 'timeScale' && (this.paces() as readonly unknown[]).includes(val)) next.timeScale = val as number
        else if (k === 'crowdSpeed' && (CROWD_SPEEDS as readonly unknown[]).includes(val)) next.crowdSpeed = val as number
        else if (k === 'grade' && gradeSelectable(val)) next.grade = val
        // a combination the table no longer offers falls back to the grade's default; it does not drop pace and grade
        else if (k === 'combo') next.combo = comboKnown(val) ? val : null
        else if (k === 'tier' && tierKnown(val)) next.tier = val
        else throw new Error('bad time setting')
      }
      this.v = next
    } catch {
      this.storage?.removeItem(TIME_STORAGE_KEY)
    }
  }

  private emit(): void {
    for (const fn of this.listeners) fn()
  }
}

const browserStorage = (): BindingStorage | undefined => {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage
  } catch {
    return undefined
  }
}

/** The app's time settings: Settings → Time writes them, the Station scene reads them. */
export const timeSettings = new TimeSettings(browserStorage(), !!import.meta.env?.DEV)
