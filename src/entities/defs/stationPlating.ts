/**
 * Hull plating on the tower (Q150, owner 2026-12-05, after looking at main 790c2cc: "the modules look okay now, much
 * better. The body of the station is still unrealistic. Perhaps we need a texture, maybe some metal, maybe color or
 * shades"). `docs/research/exterior-material-analysis.md` option 3's panel skin, inside P4 (detail as geometry, no
 * textures): the tower's turned body goes hardware grey (`tmpl.metal`), and each facet of drums A, B and C carries a grid
 * of plates with a 1 m gap between them, so the grey reads as panel seams. Plates come in four tones, drawn by a seeded
 * LCG (the same every build): hull white, panel grey, a cool metal inlay and a little gold foil (the thermal blanket
 * real stations wear). Boxes only: +0 draw calls (the exterior already batches box; a slot is an instance colour).
 * Sizes and shares `[proposal]`.
 */
import type { EntityDef, Part } from '../types'
import { SIDES, facets } from '@/universe/stationShape'
import { lcg, towerDrums } from './stationEquipment'

const DEF = { collider: { mode: 'none' as const }, instancing: 'batch' as const, note: '[proposal] station exterior r3, Q150 (owner 2026-12-05)' }

/** Plate tones and their shares (cumulative draw): mostly white, a grey, a metal inlay, a little foil. */
export const PLATE_TONES: readonly { slot: string; share: number }[] = [
  { slot: 'tmpl.panel', share: 0.5 },
  { slot: 'tmpl.panelB', share: 0.28 },
  { slot: 'tmpl.ext.inlay', share: 0.14 },
  { slot: 'tmpl.ext.foil', share: 0.08 },
]

/** The plate grid: target plate height, columns a facet per drum, the gap (seam) and the plate's thickness, m. */
export const PLATING = { rowH: 9, gap: 1, t: 0.4, cols: { A: 2, B: 2, C: 3 } as Record<string, number> } as const

function toneOf(u: number): string {
  let acc = 0
  for (const t of PLATE_TONES) {
    acc += t.share
    if (u < acc) return t.slot
  }
  return PLATE_TONES[0]!.slot
}

/** The plates on the tower's three drums (station frame, the tower's own lathe phase). */
export function corePlating(): EntityDef {
  const rnd = lcg(150)
  const parts: Part[] = []
  const { gap, t } = PLATING
  for (const d of towerDrums()) {
    const face = d.r * Math.cos(Math.PI / SIDES)
    const span = d.y1 - d.y0
    const rows = Math.max(1, Math.round(span / PLATING.rowH))
    const ph = span / rows
    const cols = PLATING.cols[d.name] ?? 2
    for (const f of facets(face)) {
      const pw = f.len / cols
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const along = (c + 0.5) * pw - f.len / 2
          const y = d.y0 + r * ph + gap / 2
          const [nx, nz] = f.n
          const [tx, tz] = f.t
          const out = face + t / 2
          parts.push({
            name: `plate${d.name}${f.k}-${r}-${c}`,
            prim: { kind: 'box' },
            at: [out * nx + along * tx, y, out * nz + along * tz],
            size: [pw - gap, ph - gap, t],
            slot: toneOf(rnd()),
            rot: [0, f.rotY, 0],
          })
        }
      }
    }
  }
  return { def: 'ext.core.plating', parts, ...DEF }
}
