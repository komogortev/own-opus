/**
 * Washroom fixtures (owner O44, playthrough 2026-12-05: "the washrooms are empty: fill them"): a block of three WC
 * stalls (partitions, doors, a toilet in each), a basin counter with mirror, light and hand dryer, a waste bin. The six
 * washroom risers (`w1_*`, `w2_*`, decks 1–3) wear the same spec (`station/rooms/washrooms.ts`).
 *
 * Boxes and 12-sided cylinders only, slots the rooms already draw with plus three of their own, so a kind adds
 * instances, not draw calls. Colliders by the size rule (plan §4). Front = local −z, base at y = 0. Units m. Every look
 * and size is `[proposal]`.
 */
import type { EntityDef, Part, Vec3 } from '../types'
import type { PropInfo } from './stationProps'

const box = (name: string, at: Vec3, size: Vec3, slot: string, o: Partial<Part> = {}): Part => ({ name, prim: { kind: 'box' }, at, size, slot, ...o })
const cyl = (name: string, at: Vec3, size: Vec3, slot: string, o: Partial<Part> = {}): Part => ({ name, prim: { kind: 'cylinder', segments: 12 }, at, size, slot, ...o })
const nd = { collide: false }
const unlit = { collide: false, shader: 'unlit' as const }

const BASE = { collider: { mode: 'bounds' as const }, instancing: 'batch' as const, note: '[proposal] washrooms (O44)' }
const SMALL = { collider: { mode: 'none' as const }, instancing: 'batch' as const, note: '[proposal] washrooms (O44)' }

/** Stall width and depth, m. */
export const STALL = { w: 0.95, d: 1.5, n: 3 }

/** A toilet: a bowl, a seat and lid, a cistern against the back. Centred at `x`, its back at `zBack`. */
function toilet(i: number, x: number, zBack: number): Part[] {
  return [
    cyl(`bowl${i}`, [x, 0, zBack - 0.42], [0.38, 0.4, 0.5], 'prop.lodge.ceramic', nd),
    cyl(`seat${i}`, [x, 0.4, zBack - 0.42], [0.4, 0.03, 0.48], 'prop.wash.seat', nd),
    box(`cistern${i}`, [x, 0.42, zBack - 0.12], [0.42, 0.38, 0.18], 'prop.lodge.ceramic', nd),
    box(`flush${i}`, [x, 0.8, zBack - 0.12], [0.08, 0.02, 0.05], 'prop.med.chrome', nd),
    box(`roll${i}`, [x + 0.36, 0.62, zBack - 0.55], [0.04, 0.12, 0.12], 'prop.lodge.towel', nd),
  ]
}

/**
 * Three WC stalls in a row: a tiled back panel, partitions between and at the ends (lifted 15 cm off the floor), a
 * header rail, a door on each front (the middle one stands ajar), a toilet in each, an occupancy tab on each door.
 */
export function stalls(): EntityDef {
  const { w, d, n } = STALL
  const W = w * n
  const zB = d / 2
  const zF = -d / 2
  const parts: Part[] = [box('back', [0, 0, zB - 0.03], [W + 0.06, 2.1, 0.06], 'prop.lodge.tile')]
  for (let k = 0; k <= n; k++) parts.push(box(`partition${k}`, [-W / 2 + k * w, 0.15, 0], [0.04, 1.85, d], 'prop.wash.partition'))
  for (let k = 0; k <= n; k++) parts.push(box(`foot${k}`, [-W / 2 + k * w, 0, zF + 0.05], [0.05, 0.15, 0.05], 'prop.med.chrome', nd))
  parts.push(box('header', [0, 2.0, zF], [W + 0.06, 0.06, 0.06], 'prop.med.chrome', nd))
  for (let i = 0; i < n; i++) {
    const x = -W / 2 + (i + 0.5) * w
    const ajar = i === 1
    // A door hinged on its left post; the ajar one turned 0.5 rad into the stall.
    const dw = w - 0.08
    const hx = x - w / 2 + 0.04
    const a = ajar ? 0.5 : 0
    parts.push(box(`door${i}`, [hx + (Math.cos(a) * dw) / 2, 0.15, zF + (Math.sin(a) * dw) / 2], [dw, 1.75, 0.035], 'prop.wash.door', { rot: [0, -a, 0] }))
    if (!ajar) parts.push(box(`tab${i}`, [x + 0.3, 1.0, zF - 0.03], [0.06, 0.03, 0.02], i === 0 ? 'prop.amen.red' : 'prop.wash.vacant', unlit))
    parts.push(...toilet(i, x, zB - 0.06))
  }
  return { def: 'wash.stalls', parts, ...BASE }
}

/** A basin counter, 2.0 m: two basins and taps on a stone top, a mirror and a light strip above, a hand dryer to one side. */
export function basins(): EntityDef {
  const parts: Part[] = [
    box('cabinet', [0, 0.1, 0.04], [2.0, 0.72, 0.5], 'prop.wash.partition'),
    box('kick', [0, 0, 0.06], [1.94, 0.1, 0.46], 'prop.med.dark', nd),
    box('top', [0, 0.82, 0], [2.06, 0.05, 0.58], 'prop.amen.slate'),
    box('splash', [0, 0.87, 0.27], [2.06, 0.12, 0.04], 'prop.amen.slate', nd),
    box('mirror', [0, 1.1, 0.27], [1.9, 0.8, 0.02], 'prop.lodge.mirror', nd),
    box('light', [0, 1.96, 0.25], [1.7, 0.05, 0.06], 'prop.lodge.light', unlit),
    box('dryer', [1.32, 1.05, 0.21], [0.28, 0.32, 0.16], 'prop.med.chrome', nd),
    box('dryerMouth', [1.32, 1.02, 0.12], [0.16, 0.03, 0.02], 'prop.med.dark', nd),
  ]
  for (const [i, x] of [-0.5, 0.5].entries()) {
    parts.push(cyl(`basin${i}`, [x, 0.86, -0.02], [0.42, 0.05, 0.32], 'prop.lodge.ceramic', nd))
    parts.push(box(`tap${i}`, [x, 0.87, 0.18], [0.03, 0.16, 0.03], 'prop.med.chrome', nd))
    parts.push(box(`spout${i}`, [x, 1.0, 0.12], [0.03, 0.02, 0.1], 'prop.med.chrome', nd))
    parts.push(box(`soap${i}`, [x + 0.28, 0.87, 0.18], [0.06, 0.14, 0.06], 'prop.wash.vacant', nd))
  }
  return { def: 'wash.basins', parts, ...BASE }
}

/** A pedal bin. */
export function bin(): EntityDef {
  return {
    def: 'wash.bin',
    parts: [cyl('body', [0, 0, 0], [0.28, 0.48, 0.28], 'prop.med.chrome'), cyl('lid', [0, 0.48, 0], [0.29, 0.03, 0.29], 'prop.med.dark', nd), box('pedal', [0, 0, -0.16], [0.1, 0.03, 0.05], 'prop.med.dark', nd)],
    ...SMALL,
  }
}

/** A floor sign: "wet floor", folded A-frame. */
export function wetSign(): EntityDef {
  return {
    def: 'wash.wet-sign',
    parts: [box('a', [0, 0, -0.06], [0.3, 0.62, 0.02], 'prop.amen.goodB', { rot: [0.18, 0, 0] }), box('b', [0, 0, 0.06], [0.3, 0.62, 0.02], 'prop.amen.goodB', { rot: [-0.18, 0, 0] })],
    ...BASE, // the size rule: its tilted leaves span more than 0.35 m

  }
}

export const WASH_BASE: readonly EntityDef[] = [stalls(), basins(), bin(), wetSign()]

export const WASH_PROPS: readonly { info: PropInfo; make: () => EntityDef }[] = [
  { info: { def: 'wash.stalls', title: 'WC stalls', place: 'route', why: 'Owner O44: the washrooms were empty; three stalls per riser.' }, make: stalls },
  { info: { def: 'wash.basins', title: 'Basin counter', place: 'route', why: 'Owner O44: a washroom has basins, a mirror and a dryer.' }, make: basins },
]
