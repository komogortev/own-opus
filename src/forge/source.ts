/**
 * Forge F0: an asset as TypeScript source (what `save()` writes to `src/entities/defs/<file>.ts`) and the module it
 * reloads from. The file imports only a type, so it carries no runtime dependency and the game can import it as any
 * other def file. One part per line: a diff of two saves reads part by part.
 */
import { poseProblems, type PoseSet } from '@/entities/pose'
import type { EntityDef } from '@/entities/types'
import { FAMILIES, type AssetDef, type Cue, type LineSet } from '@/entities/asset'

/** The contract's types live in `src/entities/asset.ts` (L66); the forge keeps its own names for them. */
export { FAMILIES, assetFromModule, type YachtFamily, type LineSet, type Hook, type Door, type Cue, type Seat } from '@/entities/asset'
export type ForgeAsset = AssetDef

export const CUE_SOUNDS = ['static', 'tone', 'siren'] as const

/** A cue's problems: an empty list when it is well formed. */
export function cueProblems(c: Cue): string[] {
  const out: string[] = []
  if (!c.name) out.push('a cue has no name')
  if (!c.parts?.length || c.parts.some((p) => !p)) out.push(`cue '${c.name}': no part prefixes`)
  if (c.on !== 'click' && c.on !== 'use') out.push(`cue '${c.name}': trigger '${c.on}' (known: click, use)`)
  if (!(CUE_SOUNDS as readonly string[]).includes(c.sound)) out.push(`cue '${c.name}': sound '${c.sound}' (known: ${CUE_SOUNDS.join(', ')})`)
  if (!(c.seconds > 0 && c.seconds <= 10)) out.push(`cue '${c.name}': seconds ${c.seconds} (0 < s <= 10)`)
  if (c.reach !== undefined && !(c.reach > 0)) out.push(`cue '${c.name}': reach ${c.reach}`)
  return out
}

/** A line set's problems: an empty list when it is well formed. */
export function lineProblems(l: LineSet): string[] {
  const out: string[] = []
  if (!l.name) out.push('a line set has no name')
  if (l.seg.length % 6) out.push(`lines '${l.name}': ${l.seg.length} numbers, not whole segments (6 each)`)
  if (!l.seg.every(Number.isFinite)) out.push(`lines '${l.name}': a non-finite number`)
  return out
}

const IDENT = /^[A-Za-z_$][A-Za-z0-9_$]*$/
const str = (s: string) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`

/** A literal on one line: unquoted keys where they are identifiers, numbers exact (`String(n)` round-trips). */
export function lit(v: unknown): string {
  if (v === null) return 'null'
  if (typeof v === 'string') return str(v)
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) throw new Error(`forge source: non-finite number ${v}`)
    return Object.is(v, -0) ? '0' : String(v)
  }
  if (typeof v === 'boolean') return String(v)
  if (Array.isArray(v)) return `[${v.map(lit).join(', ')}]`
  if (typeof v === 'object') {
    const e = Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined)
    return e.length ? `{ ${e.map(([k, x]) => `${IDENT.test(k) ? k : str(k)}: ${lit(x)}`).join(', ')} }` : '{}'
  }
  throw new Error(`forge source: cannot write a ${typeof v}`)
}

function defSource(d: EntityDef, pad: string): string {
  const { parts, ...rest } = d
  const head = Object.entries(rest)
    .filter(([, x]) => x !== undefined)
    .map(([k, x]) => `${pad}  ${k}: ${lit(x)},`)
  return [`${pad}{`, ...head, `${pad}  parts: [`, ...parts.map((p) => `${pad}    ${lit(p)},`), `${pad}  ],`, `${pad}},`].join('\n')
}

function linesSource(name: string, lines: LineSet[][]): string[] {
  return [
    '/** Per LOD: straight lines (flat x, y, z pairs, 6 numbers a segment), one LineSegments draw per LOD. */',
    `export const ${name}_LINES: readonly (readonly { name: string; slot: string; seg: readonly number[] }[])[] = [`,
    ...lines.flatMap((sets) => ['  [', ...sets.map((l) => `    ${lit(l)},`), '  ],']),
    ']',
    '',
  ]
}

export function assetSource(a: ForgeAsset, header = ''): string {
  if (!/^[A-Z][A-Z0-9_]*$/.test(a.name)) throw new Error(`forge source: asset name '${a.name}' must be UPPER_SNAKE`)
  if (a.family !== undefined && !FAMILIES.includes(a.family)) throw new Error(`forge source: family '${a.family}' (known: ${FAMILIES.join(', ')})`)
  for (const l of (a.lines ?? []).flat()) {
    const p = lineProblems(l)
    if (p.length) throw new Error(`forge source: ${p.join('; ')}`)
  }
  for (const c of a.cues ?? []) {
    const p = cueProblems(c)
    if (c.toggle && !(a.poses ?? []).some((s) => s.name === c.toggle)) p.push(`cue '${c.name}': toggles '${c.toggle}', no such pose set`)
    if (p.length) throw new Error(`forge source: ${p.join('; ')}`)
  }
  for (const s of a.poses ?? []) {
    const p = poseProblems(s, a.lods[0]?.parts ?? [])
    if (p.length) throw new Error(`forge source: ${p.join('; ')}`)
  }
  const doc = header ? `/**\n${header.split('\n').map((l) => ` * ${l}`.trimEnd()).join('\n')}\n */\n` : ''
  return [
    `${doc}import type { EntityDef } from '../types'`,
    '',
    `/** Distances (m) at which LOD i hands over to LOD i + 1. */`,
    `export const ${a.name}_LOD_DISTANCES: readonly number[] = ${lit(a.lodDistances)}`,
    '',
    ...(a.family ? [`/** The yacht family (\`docs/forge/yacht-refs.md\`). */`, `export const ${a.name}_FAMILY: ${FAMILIES.map(lit).join(' | ')} = ${lit(a.family)}`, ''] : []),
    ...(a.lines ? linesSource(a.name, a.lines) : []),
    ...(a.hooks ? ['/** Attach lines for later parts: root a → b, deploy direction (def space). */', `export const ${a.name}_HOOKS: readonly { name: string; a: number[]; b: number[]; deploy: number[] }[] = [`, ...a.hooks.map((h) => `  ${lit(h)},`), ']', ''] : []),
    ...(a.doors ? ['/** Enterable doors: opening centre, crossing normal, size, leaf parts (name prefix), slide when open. */', `export const ${a.name}_DOORS: readonly { name: string; center: number[]; normal: number[]; width: number; height: number; slide: number[]; open?: 'slide' | 'iris'; dock?: boolean }[] = [`, ...a.doors.map((d) => `  ${lit(d)},`), ']', ''] : []),
    ...(a.cues ? ['/** Sounds on use: a click on a part named with one of `parts` plays `sound` for `seconds` (within `reach` m on foot). */', `export const ${a.name}_CUES: readonly { name: string; parts: string[]; on: 'click' | 'use'; sound: 'static' | 'tone' | 'siren'; seconds: number; reach?: number; toggle?: string }[] = [`, ...a.cues.map((c) => `  ${lit(c)},`), ']', ''] : []),
    ...(a.poses ? ['/** Parts that move together between named poses (the first is the def pose); a hung part rides the end of its parent. */', `export const ${a.name}_POSES: readonly { name: string; seconds: number; parts: { part: string; parent?: string }[]; poses: Record<string, number[][]> }[] = [`, ...a.poses.map((p) => `  ${lit(p)},`), ']', ''] : []),
    ...(a.seats ? ['/** Places that hold him: zone (centre, half sizes), where he stands, which way he faces. */', `export const ${a.name}_SEATS: readonly { name: string; zone: { center: number[]; half: number[] }; stand: number[]; facing: number[] }[] = [`, ...a.seats.map((p) => `  ${lit(p)},`), ']', ''] : []),
    `/** LOD0 first. */`,
    `export const ${a.name}: readonly EntityDef[] = [`,
    ...a.lods.map((d) => defSource(d, '  ')),
    ']',
    '',
  ].join('\n')
}

/** File name for an asset: 'YACHT_TERN' -> 'yachtTern'. */
export const fileStem = (name: string) => name.toLowerCase().replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase())
