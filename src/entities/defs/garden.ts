/**
 * The roof garden's props (owner order O84, playthrough 2026-12-05 round 2: "the roof garden is empty"; plan
 * `docs/plans/scene-detail-grade.md` §3 Garden: planters, trees, benches, path stones). Boxes and 6/8/12-sided
 * cylinders only, the primitives the rooms already batch, so a kind adds instances, not draw calls. Colliders by the
 * size rule (plan §4): `bounds` for the beds, the trees' tubs and the benches, `none` for the stepping stones. Front =
 * local −z, base at y = 0. Units m. Every look and size is `[proposal]`.
 */
import type { EntityDef, Part, Vec3 } from '../types'
import type { PropInfo } from './stationProps'

const box = (name: string, at: Vec3, size: Vec3, slot: string, o: Partial<Part> = {}): Part => ({ name, prim: { kind: 'box' }, at, size, slot, ...o })
const cyl = (name: string, segments: 6 | 8 | 12, at: Vec3, size: Vec3, slot: string, o: Partial<Part> = {}): Part => ({ name, prim: { kind: 'cylinder', segments }, at, size, slot, ...o })
const nd = { collide: false }

const BASE = { collider: { mode: 'bounds' as const }, instancing: 'batch' as const, note: '[proposal] deck 3 roof garden' }
const SMALL = { collider: { mode: 'none' as const }, instancing: 'batch' as const, note: '[proposal] deck 3 roof garden' }

/** A raised planter bed, 2.4 m: a timber box, soil, a row of shrubs and a scatter of flowers. Long along x. */
export function plantBed(): EntityDef {
  const parts: Part[] = [
    box('box', [0, 0, 0], [2.4, 0.5, 0.9], 'prop.lodge.wood'),
    box('rim', [0, 0.5, 0], [2.46, 0.04, 0.96], 'prop.lodge.frame', nd),
    box('soil', [0, 0.5, 0], [2.3, 0.03, 0.8], 'prop.office.stem', nd),
  ]
  for (let k = 0; k < 4; k++) parts.push(box(`shrub${k}`, [-0.86 + k * 0.57, 0.52, 0.12 * (k % 2 ? 1 : -1)], [0.5, 0.42 + (k % 3) * 0.08, 0.5], k % 2 ? 'prop.office.leaf' : 'prop.office.leafB', { ...nd, rot: [0, k * 0.5, 0] }))
  const FLOWERS = ['prop.amen.goodA', 'prop.amen.goodB', 'prop.amen.goodC'] as const
  for (let k = 0; k < 6; k++) parts.push(cyl(`flower${k}`, 6, [-1.0 + k * 0.4, 0.53, -0.3 + (k % 2) * 0.6], [0.12, 0.22, 0.12], FLOWERS[k % 3], nd))
  return { def: 'garden.bed', parts, ...BASE }
}

/** A tree in a round tub: a trunk, two tiers of crown under the 4 m roof. The tub collides; the crown is above the body band. */
export function gardenTree(): EntityDef {
  return {
    def: 'garden.tree',
    parts: [
      cyl('tub', 12, [0, 0, 0], [1.2, 0.6, 1.2], 'prop.amen.planter'),
      cyl('soil', 12, [0, 0.6, 0], [1.1, 0.02, 1.1], 'prop.office.stem', nd),
      cyl('trunk', 8, [0, 0.6, 0], [0.18, 1.7, 0.18], 'prop.office.stem', nd),
      cyl('crownA', 12, [0, 1.9, 0], [1.9, 0.8, 1.9], 'prop.office.leaf', nd),
      cyl('crownB', 12, [0, 2.6, 0], [1.3, 0.7, 1.3], 'prop.office.leafB', nd),
      cyl('crownC', 8, [0, 3.2, 0], [0.7, 0.4, 0.7], 'prop.office.leaf', nd),
    ],
    ...BASE,
  }
}

/** A park bench, 1.6 m: iron ends, five timber slats (three seat, two back). Seats two. */
export function gardenBench(): EntityDef {
  const parts: Part[] = [
    ...[-0.72, 0.72].map((x, i) => box(`end${i}`, [x, 0, 0.02], [0.06, 0.76, 0.5], 'prop.med.dark')),
    ...[-0.14, 0, 0.14].map((z, i) => box(`seat${i}`, [0, 0.42, z - 0.02], [1.56, 0.04, 0.11], 'prop.lodge.wood')),
    ...[0.55, 0.7].map((y, i) => box(`back${i}`, [0, y, 0.2], [1.56, 0.1, 0.03], 'prop.lodge.wood', nd)),
  ]
  return { def: 'garden.bench', parts, ...BASE }
}

/** A flat stepping stone of the garden's path (visual only). */
export function steppingStone(): EntityDef {
  return { def: 'garden.stone', parts: [cyl('stone', 8, [0, 0, 0], [0.62, 0.04, 0.5], 'prop.lodge.tile')], ...SMALL }
}

export const GARDEN_BASE: readonly EntityDef[] = [plantBed(), gardenTree(), gardenBench(), steppingStone()]

/** Gallery entries (place `observation`: deck 3). */
export const GARDEN_PROPS: readonly { info: PropInfo; make: () => EntityDef }[] = [
  { info: { def: 'garden.bed', title: 'Planter bed', place: 'observation', why: 'Owner O84: the roof garden is empty (plan §3 garden: planters).' }, make: plantBed },
  { info: { def: 'garden.tree', title: 'Garden tree', place: 'observation', why: 'Owner O84: the roof garden needs its trees.' }, make: gardenTree },
  { info: { def: 'garden.bench', title: 'Park bench', place: 'observation', why: 'Owner O84: a garden to sit in.' }, make: gardenBench },
]
