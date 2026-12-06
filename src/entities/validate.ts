/**
 * Definition rules (Spec B §2, §3): every one is a build error that names the def and the field. Typed TS data
 * already rejects most of these at compile time; this check guards casts, generated defs and registry gaps (a kind
 * the registry lacks is "unknown" even when the type allows it).
 */
import { ACCENT_SLOT, type Palette } from './palette'
import type { BehaviourRegistry } from './behaviours'
import { KIT_KINDS, SHADER_VARIANTS, type EntityDef, type KitPrimitive } from './types'

export interface DefEnv {
  palette: Palette
  behaviours: BehaviourRegistry
  signals: ReadonlySet<string>
}

const finite3 = (v: unknown) => Array.isArray(v) && v.length === 3 && v.every((x) => Number.isFinite(x))

/** Problems with `def` (empty = valid). */
export function defProblems(def: EntityDef, env: DefEnv): string[] {
  const out: string[] = []
  if (!def.parts.length) out.push('has no parts')
  const names = new Set<string>()
  for (const p of def.parts) {
    const at = `part '${p.name}'`
    if (names.has(p.name)) out.push(`${at}: duplicate part name`)
    names.add(p.name)
    if (!finite3(p.at)) out.push(`${at}: at must be 3 finite numbers`)
    if (!finite3(p.size) || p.size.some((s) => s <= 0)) out.push(`${at}: size must be 3 numbers > 0`)
    if (p.rot && !finite3(p.rot)) out.push(`${at}: rot must be 3 finite numbers`)
    if (!env.palette.has(p.slot)) out.push(`${at}: unknown palette slot '${p.slot}'`)
    if (p.slot === ACCENT_SLOT && !env.palette.accentAllowed(def.def)) out.push(`${at}: the accent slot is reserved (P2) and '${def.def}' is not on its allow-list`)
    const shader = p.shader ?? 'toon'
    if (!(SHADER_VARIANTS as readonly string[]).includes(shader)) out.push(`${at}: unknown shader variant '${shader}' (known: ${SHADER_VARIANTS.join(', ')})`)
    if (p.opacity !== undefined && shader !== 'glass') out.push(`${at}: opacity is only for shader 'glass'`)
    if (shader === 'glass' && (p.opacity === undefined || !(p.opacity > 0 && p.opacity <= 1))) out.push(`${at}: glass needs opacity in (0, 1]`)
    if (p.prim.kind === 'jitter') out.push(`${at}: jitter primitives come from a theme (slice E5), not a plain def`)
    else if ((KIT_KINDS as readonly string[]).includes(p.prim.kind)) for (const k of kitProblems(p.prim as KitPrimitive)) out.push(`${at}: ${k}`)
    else if (!['box', 'cylinder', 'cone', 'ico'].includes(p.prim.kind)) out.push(`${at}: unknown primitive '${(p.prim as { kind: string }).kind}'`)
    if (p.collide === true && def.collider.mode === 'none') out.push(`${at}: collide: true but the collider mode is 'none'`)
  }
  if (!['parts', 'bounds', 'none'].includes(def.collider.mode)) out.push(`unknown collider mode '${def.collider.mode}'`)
  if (def.instancing !== 'batch' && def.instancing !== 'unique') out.push(`unknown instancing '${def.instancing}'`)
  for (const [k, v] of Object.entries(def.anchors ?? {})) if (!finite3(v)) out.push(`anchor '${k}' must be 3 finite numbers`)
  if (def.lod) {
    for (const k of Object.keys(def.lod)) if (k !== 'cullBeyond') out.push(`unknown lod key '${k}' (v1 knows only cullBeyond)`)
    if (!(def.lod.cullBeyond > 0)) out.push(`lod.cullBeyond must be > 0`)
  }
  if (def.ramp !== undefined && def.ramp !== 'none') out.push(`unknown ramp '${def.ramp}'`)
  for (const b of def.behaviours ?? []) {
    const kind = env.behaviours.get(b.kind)
    if (!kind) {
      out.push(`unknown behaviour '${b.kind}'; known: ${env.behaviours.known().join(', ')}`)
      continue
    }
    const part = (b as { part?: string }).part
    if (part !== undefined && !names.has(part)) out.push(`${b.kind}: unknown part '${part}'`)
    const when = (b as { when?: string }).when
    if (when !== undefined && !env.signals.has(when)) out.push(`${b.kind}: undeclared signal '${when}' (declared: ${[...env.signals].join(', ') || 'none'})`)
    const slot = (b as { slot?: string }).slot
    if (slot !== undefined && !env.palette.has(slot)) out.push(`${b.kind}: unknown palette slot '${slot}'`)
    for (const p of kind.check?.(b, def) ?? []) out.push(`${b.kind}: ${p}`)
  }
  return out
}

const inCell = (r: number, y: number) => r >= 0 && r <= 0.5 && y >= 0 && y <= 1
const sidesOk = (n: number) => Number.isInteger(n) && n >= 3 && n <= 16

/**
 * A kit shape in a def keeps to the unit cell (r ≤ 0.5, y in [0, 1]) with 3–16 sides, so the faceted look holds and
 * the world's bounds, colliders and corner AO stay right.
 */
export function kitProblems(p: KitPrimitive): string[] {
  const out: string[] = []
  const pts = (list: readonly (readonly number[])[], what: string, min: number) => {
    if (list.length < min) out.push(`${p.kind}: needs at least ${min} ${what} points`)
    if (!list.every((q) => q.length === 2 && q.every(Number.isFinite))) out.push(`${p.kind}: ${what} points must be finite [a, b] pairs`)
  }
  if ('sides' in p && !sidesOk(p.sides)) out.push(`${p.kind}: sides must be an integer 3–16`)
  switch (p.kind) {
    case 'lathe':
      pts(p.profile, 'profile', 2)
      if (!p.profile.every(([r, y]) => inCell(r, y))) out.push('lathe: profile leaves the unit cell (r 0–0.5, y 0–1)')
      break
    case 'ring':
      if (!(p.inner >= 0 && p.inner < p.outer && inCell(p.outer, p.lift ?? 0))) out.push('ring: needs 0 ≤ inner < outer ≤ 0.5 and lift in [0, 1]')
      break
    case 'cap':
      if (!(Number.isInteger(p.rings) && p.rings >= 1 && p.rings <= 12)) out.push('cap: rings must be an integer 1–12')
      if (!(p.cover > 0 && p.cover <= Math.PI)) out.push('cap: cover must be in (0, π]')
      break
    case 'extrude':
      pts(p.outline, 'outline', 3)
      if (!p.outline.every(([x, y]) => Math.abs(x) <= 0.5 && y >= 0 && y <= 1)) out.push('extrude: outline leaves the unit cell (x −0.5–0.5, y 0–1)')
      break
  }
  return out
}
