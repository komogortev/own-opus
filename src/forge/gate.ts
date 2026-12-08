/**
 * Forge F0: the "cheap to render" gate (owner 2026-12-06 chose real-time budgets as what "performing" means). Every
 * number here is `[proposal]` until the owner settles it. Static checks run headless on the asset; the fleet check
 * needs a measured bench (`bench.ts`, `__forge.bench()`) and fails as "not measured" without one: never an estimate.
 */
import { defProblems, type DefEnv } from '@/entities/validate'
import { createPalette } from '@/entities/palette'
import { defaultBehaviours } from '@/entities/behaviours'
import { PALETTE } from '@/render/palette'
import { SHADER_VARIANTS } from '@/entities/types'
import { describeDef, type DefDescription } from './bake'
import { lineProblems, type ForgeAsset } from './source'

/** `[proposal]` 2026-12-06 (task brief): the per-yacht budget. */
export const GATE = {
  lod0Triangles: 20_000,
  drawCallsPerLod: 3,
  shaders: SHADER_VARIANTS as readonly string[], // toon, glass, unlit: no PBR, no env reflections
  lods: 3,
  /** LOD2's sail = one quad: a 4-sided flat fan (4 triangles; `Part` has no plane primitive) + an unlit glint line. */
  lod2SailTriangles: 4,
  fleet: 12,
  fleetFps: 60,
} as const

export interface FleetMeasure {
  yachts: number
  frames: number
  fps: number
  avgFrameMs: number
  p95FrameMs: number
  /** GPU time of one frame, EXT_disjoint_timer_query_webgl2, median / p90 ms (null without the extension). */
  gpuMs: { med: number; p90: number } | null
  drawCalls: number
  triangles: number
  canvas: [number, number]
  /** Which LOD each yacht drew in the measured frame. */
  lodHistogram: number[]
  forcedLod0: boolean
  /** The fleet camera: 'near' (in among the yachts, mixed LODs) or 'fit' (all of them in frame, far). */
  view?: 'fit' | 'near'
}

export interface GateCheck {
  id: string
  rule: string
  measured: number | string
  limit: number | string
  pass: boolean
}

export const forgeEnv = (): DefEnv => ({ palette: createPalette({ slots: PALETTE }), behaviours: defaultBehaviours(), signals: new Set() })

const isSail = (n: string) => n.startsWith('sail')
const isGlint = (n: string) => n.startsWith('glint')

export function gateChecks(asset: ForgeAsset, fleet: FleetMeasure | null, env: DefEnv = forgeEnv()): GateCheck[] {
  const out: GateCheck[] = []
  const d: DefDescription[] = asset.lods.map((def, i) => describeDef(def, asset.lines?.[i]))
  out.push({ id: 'lods', rule: 'three LODs', measured: asset.lods.length, limit: GATE.lods, pass: asset.lods.length === GATE.lods })
  out.push({
    id: 'lodDistances',
    rule: 'one rising hand-over distance per LOD step',
    measured: asset.lodDistances.join(', ') || 'none',
    limit: `${GATE.lods - 1} rising`,
    pass: asset.lodDistances.length === asset.lods.length - 1 && asset.lodDistances.every((x, i, a) => x > 0 && (i === 0 || x > a[i - 1]!)),
  })
  asset.lods.forEach((def, i) => {
    const probs = defProblems(def, env)
    out.push({ id: `lod${i}.valid`, rule: 'def validates (slots, shaders, kit cells)', measured: probs.length ? probs.join('; ') : 'ok', limit: 'ok', pass: !probs.length })
    const lines = asset.lines?.[i] ?? []
    const lineProbs = lines.flatMap((l) => [...lineProblems(l), ...(env.palette.has(l.slot) ? [] : [`lines '${l.name}': unknown slot '${l.slot}'`])])
    if (lines.length) out.push({ id: `lod${i}.lines`, rule: 'line sets well formed, palette slots only', measured: lineProbs.length ? lineProbs.join('; ') : 'ok', limit: 'ok', pass: !lineProbs.length })
    out.push({ id: `lod${i}.drawCalls`, rule: 'draw calls: one per shader (slots as vertex colour) + one for lines', measured: d[i]!.drawCalls, limit: GATE.drawCallsPerLod, pass: d[i]!.drawCalls <= GATE.drawCallsPerLod })
    const bad = def.parts.filter((p) => !GATE.shaders.includes(p.shader ?? 'toon')).map((p) => p.name)
    out.push({ id: `lod${i}.shaders`, rule: 'toon / glass / unlit only', measured: bad.length ? bad.join(', ') : 'ok', limit: GATE.shaders.join('/'), pass: !bad.length })
  })
  if (d[0]) out.push({ id: 'lod0.triangles', rule: 'LOD0 triangles', measured: d[0].triangles, limit: GATE.lod0Triangles, pass: d[0].triangles <= GATE.lod0Triangles })
  const l2 = asset.lods[2]
  const hasSail = asset.lods[0]?.parts.some((p) => isSail(p.name)) ?? false
  if (l2 && !hasSail) {
    // owner L9: Tern's stage 1 is the hull with the sails folded; the sail checks return with the sails (stage 2)
    out.push({ id: 'lod2.sail', rule: 'LOD2 sail = one quad (when the asset has a sail)', measured: 'n/a: no sail* part (sails folded)', limit: 'n/a', pass: true })
  }
  if (l2 && hasSail) {
    const sail = d[2]!.partList.filter((p) => isSail(p.name))
    const sailTris = sail.reduce((s, p) => s + p.triangles, 0)
    out.push({ id: 'lod2.sail', rule: 'LOD2 sail = one quad', measured: sail.length ? `${sail.length} part(s), ${sailTris} tris` : 'no sail part', limit: `1 part, ≤ ${GATE.lod2SailTriangles} tris`, pass: sail.length === 1 && sailTris <= GATE.lod2SailTriangles })
    const glint = l2.parts.filter((p) => isGlint(p.name))
    const glintLines = (asset.lines?.[2] ?? []).filter((l) => isGlint(l.name) && l.seg.length >= 6)
    const shown = [...glint.map((p) => `${p.name}:${p.shader ?? 'toon'}`), ...glintLines.map((l) => `${l.name}:lines`)]
    out.push({ id: 'lod2.glint', rule: 'LOD2 has an unlit glint line', measured: shown.join(', ') || 'none', limit: 'glint* unlit part or glint* line set', pass: (glint.length > 0 || glintLines.length > 0) && glint.every((p) => p.shader === 'unlit') })
  }
  out.push(
    fleet
      ? { id: 'fleet.fps', rule: `${GATE.fleet} yachts at ${GATE.fleetFps} fps (measured)`, measured: `${fleet.fps.toFixed(1)} fps over ${fleet.frames} frames, ${fleet.yachts} yachts, ${fleet.view ?? 'fit'} view, LODs ${fleet.lodHistogram.join('/')}${fleet.forcedLod0 ? ', LOD0 forced' : ''}`, limit: `≥ ${GATE.fleetFps}`, pass: fleet.yachts >= GATE.fleet && fleet.fps >= GATE.fleetFps - 0.5 }
      : { id: 'fleet.fps', rule: `${GATE.fleet} yachts at ${GATE.fleetFps} fps (measured)`, measured: 'not measured (run __forge.bench())', limit: `≥ ${GATE.fleetFps}`, pass: false },
  )
  return out
}
