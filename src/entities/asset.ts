/**
 * The asset contract (Forge L66, owner 2026-12-06: "organize the contract bridge so whatever we model he can
 * incorporate in render loop"). Three-free: what a forged asset declares, so the bench and the game read one shape.
 *
 * - **Parts**: per LOD an `EntityDef` (nearest first) with the distances where LOD i hands over to i + 1, and per LOD
 *   its straight line sets (rigging). The bake turns each LOD into one draw per material group + one for its lines.
 * - **States**: each door's open fraction (0 shut .. 1 open) and each pose set's pose or change in progress
 *   (`PoseClock`). Nothing else about an asset changes at runtime.
 * - **Behaviours**: doors (slide or iris, opened on approach), pose sets (one-shot moves between named poses,
 *   `pose.ts`), cues (a use plays a sound and may step a pose set), seats (a zone that holds him).
 *
 * The `.ts` def file the forge writes (`src/entities/defs/<stem>.ts`) is the source of truth; `assetFromModule` reads
 * it back. Three code mounts it through `mountAsset()` (`mountAsset.ts`), the one path the bench and the game share.
 */
import type { EntityDef } from './types'
import type { PoseSet } from './pose'

/** A yacht's family (`docs/forge/yacht-refs.md`): F1 builds the rivals from it. */
export const FAMILIES = ['disc', 'square', 'heliogyro'] as const
export type YachtFamily = (typeof FAMILIES)[number]

type V3 = [number, number, number]

/**
 * Straight lines in one palette slot: rigging, booms, film structure. `seg` is flat x, y, z pairs, 6 numbers a segment,
 * in def space. All of an LOD's line sets draw as one `LineSegments` (slot as vertex colour): one draw call.
 */
export interface LineSet {
  name: string
  slot: string
  seg: number[]
}

/**
 * A named attach line for a later slice (owner L9: stage 2 deploys the sails from the masts forward past the bow):
 * the root from `a` to `b`, def space, and the direction a part attached there deploys toward.
 */
export interface Hook {
  name: string
  a: V3
  b: V3
  deploy: V3
}

/**
 * An enterable door (owner L11): the opening is a `width` × `height` rectangle in the plane through `center`
 * (its sill at `center[1] − height / 2`), crossed along `normal`; its leaf is every part whose name starts with `name`,
 * and slides by `slide` m when open. The bench gives it a collider while shut and opens it on approach.
 * `open: 'iris'` (owner L31): instead of sliding, each disc (cylinder) leaf opens as an iris, from the full disc down to
 * a thin ring at its rim (`slide` is then unused). Default 'slide'.
 */
export interface Door {
  name: string
  center: V3
  normal: V3
  width: number
  height: number
  slide: V3
  open?: 'slide' | 'iris'
  /** false: the door stands on the flat stage (no dock ring); he reaches its sill by the asset's own ramp (owner L36). */
  dock?: boolean
}

/**
 * A use the asset answers (owner L67, L69b; 2026-12-06), declared as data so it travels with the model: using any part
 * whose name starts with one of `parts` plays `sound` for `seconds`, and with `toggle` moves that pose set to its next
 * pose. `on: 'use'` = a click or E (owner L70: E is use); `'click'` = a click only. `sound` names a WebAudio synth
 * (`src/forge/cues.ts`, no audio files). On foot the use counts within `reach` m of his eyes (default CUE_REACH); in
 * inspect mode (the orbit) any click on the part counts.
 */
export interface Cue {
  name: string
  parts: string[]
  on: 'click' | 'use'
  sound: 'static' | 'tone' | 'siren'
  seconds: number
  reach?: number
  /** A pose set (`NAME_POSES`) this use steps to its next pose. */
  toggle?: string
}

/**
 * A place that holds him (owner L69a, 2026-12-06): walking into `zone` (a box: centre, half sizes; feet inside) locks
 * him standing at `stand` (feet) facing `facing`; the movement keys do nothing and the mouse still looks. E leaves it
 * with a step along `facing`. Def space, as the walk.
 */
export interface Seat {
  name: string
  zone: { center: V3; half: V3 }
  stand: V3
  facing: V3
}

/** A forged asset: its LOD defs, nearest first, and the distances (m) at which LOD i hands over to LOD i + 1. */
export interface AssetDef {
  /** The export's base name, upper snake: 'YACHT_TERN' exports `YACHT_TERN` and `YACHT_TERN_LOD_DISTANCES`. */
  name: string
  lods: EntityDef[]
  lodDistances: number[]
  /** Yachts only (`NAME_FAMILY`). */
  family?: YachtFamily
  /** Per LOD, its line sets (`NAME_LINES`); absent = no lines. */
  lines?: LineSet[][]
  /** Attach lines for later parts (`NAME_HOOKS`). */
  hooks?: Hook[]
  /** Enterable doors (`NAME_DOORS`), LOD0 only. */
  doors?: Door[]
  /** Uses the asset answers (`NAME_CUES`, owner L67/L69b), LOD0 parts. */
  cues?: Cue[]
  /** Parts that move together between named poses (`NAME_POSES`, L69b/L72), LOD0 parts. */
  poses?: PoseSet[]
  /** Places that hold him (`NAME_SEATS`, L69a). */
  seats?: Seat[]
}

/** The asset back from a loaded def module (a static import or an `import()` of a saved file). */
export function assetFromModule(name: string, mod: Record<string, unknown>): AssetDef {
  const lods = mod[name] as EntityDef[] | undefined
  const lodDistances = mod[`${name}_LOD_DISTANCES`] as number[] | undefined
  if (!Array.isArray(lods) || !Array.isArray(lodDistances)) throw new Error(`asset: the module exports no ${name} / ${name}_LOD_DISTANCES`)
  const family = mod[`${name}_FAMILY`] as YachtFamily | undefined
  const lines = mod[`${name}_LINES`] as LineSet[][] | undefined
  const hooks = mod[`${name}_HOOKS`] as Hook[] | undefined
  const doors = mod[`${name}_DOORS`] as Door[] | undefined
  const cues = mod[`${name}_CUES`] as Cue[] | undefined
  const poses = mod[`${name}_POSES`] as PoseSet[] | undefined
  const seats = mod[`${name}_SEATS`] as Seat[] | undefined
  return {
    name,
    lods: structuredClone(lods),
    lodDistances: [...lodDistances],
    ...(family ? { family } : {}),
    ...(lines ? { lines: structuredClone(lines) } : {}),
    ...(hooks ? { hooks: structuredClone(hooks) } : {}),
    ...(doors ? { doors: structuredClone(doors) } : {}),
    ...(cues ? { cues: structuredClone(cues) } : {}),
    ...(poses ? { poses: structuredClone(poses) } : {}),
    ...(seats ? { seats: structuredClone(seats) } : {}),
  }
}

/** Where a pose set stands: settled on a pose, or a change from → to started at `t0` (ms). */
interface PoseRun {
  from: string
  to: string
  t0: number
}

/**
 * The pose sets' state over time (L69b/L72; the bench's run logic, now shared): a toggle steps a set to its next
 * pose, reversing a change in progress where it stands. Times are ms (any clock, e.g. `performance.now()`).
 */
export class PoseClock {
  private readonly runs = new Map<string, PoseRun>()

  private run(set: PoseSet): PoseRun {
    const first = Object.keys(set.poses)[0]!
    return this.runs.get(set.name) ?? { from: first, to: first, t0: 0 }
  }

  /** How far (0..1, not eased) the set's change has got at `now`; 1 when settled. */
  progress(set: PoseSet, now: number): { from: string; to: string; t: number } {
    const r = this.run(set)
    return { from: r.from, to: r.to, t: r.from === r.to ? 1 : Math.min(1, (now - r.t0) / (set.seconds * 1000)) }
  }

  /** Step the set to its next pose (reversing a change in progress where it stands). Returns the target pose. */
  toggle(set: PoseSet, now: number): string {
    const names = Object.keys(set.poses)
    const run = this.run(set)
    const t = run.from === run.to ? 1 : Math.min(1, (now - run.t0) / (set.seconds * 1000))
    const next = t < 1 ? run.from : names[(names.indexOf(run.to) + 1) % names.length]!
    const from = run.to // settled: where it stands; mid-change: reverse from where it is heading (smoothstep is symmetric)
    this.runs.set(set.name, { from, to: next, t0: t < 1 ? now - (1 - t) * set.seconds * 1000 : now })
    return next
  }

  /** The set's pose, or the change in progress and how far along it is (0..1). */
  state(set: PoseSet, now: number): { pose: string } | { from: string; to: string; t: number } {
    if (!this.runs.has(set.name)) return { pose: Object.keys(set.poses)[0]! }
    const p = this.progress(set, now)
    return p.t >= 1 || p.from === p.to ? { pose: p.to } : p
  }

  /** Forget the runs of sets the asset no longer has. */
  keepOnly(names: ReadonlySet<string>): void {
    for (const k of [...this.runs.keys()]) if (!names.has(k)) this.runs.delete(k)
  }
}
