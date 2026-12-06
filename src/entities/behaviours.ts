/**
 * Behaviour registry (Spec B §3.3–3.4): `kind → factory`. The builder resolves every declared behaviour here, so an
 * unknown kind fails at build with the kinds it knows, never silently at run time. Motion kinds run once per render
 * frame with `dtFrame` (visual only, no physics); gameplay kinds (interactable, trigger-zone) are read by the world
 * with the player's feet and have no per-frame runner.
 */
import { Matrix4, Vector3 } from 'three'
import { createRng, normalizeSeed } from '@/prefabs/random'
import type { BehaviourDecl, EntityDef, Vec3 } from './types'

export type Cadence = 'motion' | 'gameplay'

/** What a motion runner may change on its entity. */
export interface MotionTarget {
  /** `part` undefined = the whole entity (applied about its base, before the parts' own transforms). */
  setMotion(part: string | undefined, m: Matrix4): void
  /** Sets the emissive colour × intensity of the entity's materials (per batch for batched entities, D5). */
  setEmissive(color: number, intensity: number): void
  /** Resolves a palette slot. */
  color(slot: string): number
}

export interface Runner {
  tick(dt: number): void
}

export interface BehaviourKind {
  kind: string
  cadence: Cadence
  /** Extra checks beyond the generic ones (part exists, signal declared, slot exists). Returns problems. */
  check?(decl: BehaviourDecl, def: EntityDef): string[]
  /** Motion kinds only. `seed` is derived from the instance id (deterministic, no Math.random). */
  create?(decl: BehaviourDecl, target: MotionTarget, seed: number): Runner
}

export class BehaviourRegistry {
  private readonly kinds = new Map<string, BehaviourKind>()

  constructor(kinds: readonly BehaviourKind[]) {
    for (const k of kinds) {
      if (this.kinds.has(k.kind)) throw new Error(`behaviour kind '${k.kind}' registered twice`)
      this.kinds.set(k.kind, k)
    }
  }

  get(kind: string): BehaviourKind | undefined {
    return this.kinds.get(kind)
  }

  known(): string[] {
    return [...this.kinds.keys()]
  }

  /** A copy without `kind` (tests: a registry gap must make a def that uses it fail). */
  without(kind: string): BehaviourRegistry {
    return new BehaviourRegistry([...this.kinds.values()].filter((k) => k.kind !== kind))
  }
}

const TAU = Math.PI * 2
const AXES = { x: new Vector3(1, 0, 0), y: new Vector3(0, 1, 0), z: new Vector3(0, 0, 1) } as const

/** A phase in [0, 2π): a number as given, 'seeded' from the instance seed, default 0. */
function phaseOf(p: number | 'seeded' | undefined, seed: number): number {
  if (p === 'seeded') return createRng(seed)() * TAU
  return p ?? 0
}

const positive = (v: number, name: string) => (Number.isFinite(v) && v > 0 ? [] : [`${name} must be > 0, got ${v}`])
const finite = (v: number, name: string) => (Number.isFinite(v) ? [] : [`${name} must be finite, got ${v}`])

const spin: BehaviourKind = {
  kind: 'spin',
  cadence: 'motion',
  check: (d) => (d.kind === 'spin' ? finite(d.radPerS, 'spin.radPerS') : []),
  create(d, target) {
    if (d.kind !== 'spin') throw new Error('spin: wrong decl')
    let angle = 0
    const m = new Matrix4()
    return {
      tick(dt) {
        angle += d.radPerS * dt
        target.setMotion(d.part, m.makeRotationAxis(AXES[d.axis], angle))
      },
    }
  },
}

const bob: BehaviourKind = {
  kind: 'bob',
  cadence: 'motion',
  check: (d) => (d.kind === 'bob' ? [...finite(d.amp, 'bob.amp'), ...positive(d.periodS, 'bob.periodS')] : []),
  create(d, target, seed) {
    if (d.kind !== 'bob') throw new Error('bob: wrong decl')
    const phase = phaseOf(d.phase, seed)
    let t = 0
    const m = new Matrix4()
    return {
      tick(dt) {
        t += dt
        target.setMotion(d.part, m.makeTranslation(0, d.amp * Math.sin((TAU * t) / d.periodS + phase), 0))
      },
    }
  },
}

const sway: BehaviourKind = {
  kind: 'sway',
  cadence: 'motion',
  check: (d) => (d.kind === 'sway' ? [...finite(d.ampRad, 'sway.ampRad'), ...positive(d.periodS, 'sway.periodS')] : []),
  create(d, target, seed) {
    if (d.kind !== 'sway') throw new Error('sway: wrong decl')
    const phase = phaseOf(d.phase, seed)
    let t = 0
    const m = new Matrix4()
    return {
      tick(dt) {
        t += dt
        target.setMotion(d.part, m.makeRotationAxis(AXES[d.axis], d.ampRad * Math.sin((TAU * t) / d.periodS + phase)))
      },
    }
  },
}

/** Point at progress s ∈ [0, 1] along a polyline, by length. */
export function alongPath(points: readonly Vec3[], s: number): Vec3 {
  if (points.length === 1) return [...points[0]]
  const lens = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1], p[2] - points[i][2]))
  const total = lens.reduce((a, b) => a + b, 0)
  let d = Math.min(Math.max(s, 0), 1) * total
  for (let i = 0; i < lens.length; i++) {
    if (d <= lens[i] || i === lens.length - 1) {
      const f = lens[i] ? Math.min(d / lens[i], 1) : 1
      const a = points[i]
      const b = points[i + 1]
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]
    }
    d -= lens[i]
  }
  return [...points[points.length - 1]]
}

const followPath: BehaviourKind = {
  kind: 'follow-path',
  cadence: 'motion',
  check: (d) => (d.kind === 'follow-path' ? [...positive(d.durationS, 'follow-path.durationS'), ...(d.points.length ? [] : ['follow-path.points is empty'])] : []),
  create(d, target) {
    if (d.kind !== 'follow-path') throw new Error('follow-path: wrong decl')
    let t = 0
    const m = new Matrix4()
    return {
      tick(dt) {
        t += dt
        let s = t / d.durationS
        if (d.loop === 'once') s = Math.min(s, 1)
        else if (d.loop === 'loop') s = s % 1
        else s = 1 - Math.abs((s % 2) - 1) // pingpong
        if (d.ease === 'inOut') s = s * s * (3 - 2 * s)
        const p = alongPath(d.points, s)
        target.setMotion(undefined, m.makeTranslation(p[0], p[1], p[2]))
      },
    }
  },
}

const emissivePulse: BehaviourKind = {
  kind: 'emissive-pulse',
  cadence: 'motion',
  check: (d) => (d.kind === 'emissive-pulse' ? [...positive(d.periodS, 'emissive-pulse.periodS'), ...finite(d.min, 'emissive-pulse.min'), ...finite(d.max, 'emissive-pulse.max')] : []),
  create(d, target) {
    if (d.kind !== 'emissive-pulse') throw new Error('emissive-pulse: wrong decl')
    const color = target.color(d.slot)
    let t = 0
    return {
      tick(dt) {
        t += dt
        target.setEmissive(color, d.min + (d.max - d.min) * (0.5 - 0.5 * Math.cos((TAU * t) / d.periodS)))
      },
    }
  },
}

const interactable: BehaviourKind = {
  kind: 'interactable',
  cadence: 'gameplay',
  check: (d, def) => (d.kind === 'interactable' ? [...positive(d.reach, 'interactable.reach'), ...(d.anchor && !anchorKnown(def, d.anchor) ? [`unknown anchor '${d.anchor}'`] : [])] : []),
}

const triggerZone: BehaviourKind = {
  kind: 'trigger-zone',
  cadence: 'gameplay',
  check: (d) => (d.kind === 'trigger-zone' ? d.box.size.flatMap((v, i) => positive(v, `trigger-zone.box.size[${i}]`)) : []),
}

export const BUILT_IN_ANCHORS = ['base', 'top', 'front'] as const
export function anchorKnown(def: EntityDef, name: string): boolean {
  return (BUILT_IN_ANCHORS as readonly string[]).includes(name) || !!def.anchors?.[name]
}

/** The seven kinds of Spec B §3.3. */
export function defaultBehaviours(): BehaviourRegistry {
  return new BehaviourRegistry([spin, bob, sway, followPath, interactable, triggerZone, emissivePulse])
}

/** Seed for an instance's behaviours: from its id, so the same world always moves the same way. */
export const seedOf = (id: string, i: number) => normalizeSeed(`${id}/${i}`)
