/**
 * The music room's instruments (owner order O97, playthrough 2026-12-05 round 3: "the workshop becomes a music room for
 * his profession: instruments, a piano, tubes …"): an upright piano and its stool, tubular chimes on a frame, a violin on
 * its stand, a snare drum on its stand, a music stand. Each plays short tunes on the interact key
 * (`episodes/musicRoom.ts`); these are only the looks.
 *
 * Boxes and 6/8/12-sided cylinders only, the primitives the rooms already batch, on the palette's existing slots.
 * Colliders by the size rule (plan §4): the piano and the chimes frame collide; the violin, the drum, the stool and the
 * music stand stand on footprints under 0.35 m and do not (the collider budget, ledger Q49). Front = local −z (the
 * side he plays from), base at y = 0. Units m. Every look and size is `[proposal]`.
 */
import type { EntityDef, Part, Vec3 } from '../types'
import type { PropInfo } from './stationProps'

const box = (name: string, at: Vec3, size: Vec3, slot: string, o: Partial<Part> = {}): Part => ({ name, prim: { kind: 'box' }, at, size, slot, ...o })
const cyl = (name: string, segments: 6 | 8 | 12, at: Vec3, size: Vec3, slot: string, o: Partial<Part> = {}): Part => ({ name, prim: { kind: 'cylinder', segments }, at, size, slot, ...o })
const nd = { collide: false }

const BASE = { collider: { mode: 'bounds' as const }, instancing: 'batch' as const, note: '[proposal] O97' }
const SMALL = { collider: { mode: 'none' as const }, instancing: 'batch' as const, note: '[proposal] O97' }

/** An upright piano: a black case, the keybed with white and black keys, the music desk, toe blocks. */
export function piano(): EntityDef {
  const parts: Part[] = [
    box('case', [0, 0, 0.06], [1.5, 1.28, 0.58], 'prop.med.dark'),
    box('lid', [0, 1.28, 0.06], [1.54, 0.04, 0.62], 'prop.med.dark'),
    box('keybed', [0, 0.64, -0.36], [1.44, 0.1, 0.34], 'prop.med.dark'),
    box('keys', [0, 0.74, -0.4], [1.34, 0.025, 0.2], 'prop.med.paper', nd),
    box('desk', [0, 0.95, -0.26], [0.92, 0.24, 0.03], 'prop.lodge.wood', nd),
    box('pedals', [0, 0.06, -0.28], [0.3, 0.03, 0.12], 'prop.amen.brass', nd),
    ...[-0.69, 0.69].map((x, i) => box(`cheek${i}`, [x, 0.64, -0.38], [0.07, 0.2, 0.36], 'prop.med.dark', nd)),
    ...[-0.66, 0.66].map((x, i) => box(`toe${i}`, [x, 0, -0.42], [0.07, 0.64, 0.07], 'prop.med.dark', nd)),
  ]
  // The black keys: groups of two and three over the white run.
  const BLACK = [0, 1, 3, 4, 5]
  for (let o = 0; o < 4; o++) for (const k of BLACK) parts.push(box(`black${o}.${k}`, [-0.6 + o * 0.33 + k * 0.047 + 0.024, 0.765, -0.44], [0.022, 0.02, 0.12], 'prop.med.dark', nd))
  return { def: 'music.piano', parts, ...BASE }
}

/** A round piano stool. */
export function pianoStool(): EntityDef {
  return {
    def: 'music.piano-stool',
    parts: [cyl('legs', 6, [0, 0, 0], [0.26, 0.44, 0.26], 'prop.med.dark'), cyl('seat', 12, [0, 0.44, 0], [0.34, 0.06, 0.34], 'prop.amen.leather')],
    ...SMALL,
  }
}

/** Tubular chimes ("tubes"): a frame on two feet, eight brass tubes hung from the top bar, longest on the left. */
export function chimes(): EntityDef {
  const parts: Part[] = [
    ...[-0.52, 0.52].map((x, i) => box(`foot${i}`, [x, 0, 0], [0.08, 0.06, 0.44], 'prop.med.dark')),
    ...[-0.52, 0.52].map((x, i) => box(`post${i}`, [x, 0.06, 0], [0.05, 1.86, 0.05], 'prop.med.dark')),
    box('bar', [0, 1.88, 0], [1.1, 0.06, 0.06], 'prop.med.dark'),
    box('damper', [0, 1.1, 0.06], [1.0, 0.03, 0.03], 'prop.amen.felt', nd),
  ]
  for (let k = 0; k < 8; k++) {
    const len = 1.25 - k * 0.07
    parts.push(cyl(`tube${k}`, 8, [-0.4 + k * 0.115, 1.84 - len, 0], [0.04, len, 0.04], 'prop.amen.brass', nd))
  }
  parts.push(box('mallet', [0.3, 0.06, -0.1], [0.3, 0.03, 0.03], 'prop.lodge.wood', { ...nd, rot: [0, 0.5, 0] }))
  return { def: 'music.chimes', parts, ...BASE }
}

/** A violin upright on its stand, the bow beside it. */
export function violin(): EntityDef {
  return {
    def: 'music.violin',
    parts: [
      ...[[-0.1, -0.08], [0.1, -0.08], [0, 0.1]].map(([x, z], i) => box(`leg${i}`, [x, 0, z], [0.03, 0.04, 0.03], 'prop.med.dark')),
      cyl('post', 6, [0, 0, 0], [0.03, 0.42, 0.03], 'prop.med.dark'),
      box('body', [0, 0.36, -0.02], [0.2, 0.36, 0.07], 'prop.med.wood'),
      box('waist', [0, 0.47, -0.02], [0.13, 0.1, 0.071], 'prop.med.wood', nd),
      box('fingerboard', [0, 0.6, -0.065], [0.04, 0.22, 0.02], 'prop.med.dark', nd),
      box('neck', [0, 0.72, -0.02], [0.03, 0.14, 0.03], 'prop.med.wood', nd),
      box('scroll', [0, 0.86, -0.02], [0.035, 0.05, 0.05], 'prop.med.wood', nd),
      box('bridge', [0, 0.42, -0.06], [0.06, 0.02, 0.01], 'prop.lodge.frame', nd),
      box('bow', [0.11, 0.1, 0.02], [0.012, 0.66, 0.012], 'prop.lodge.wood', nd),
    ],
    ...SMALL,
  }
}

/** A snare drum on its stand, two sticks on the head. */
export function drum(): EntityDef {
  return {
    def: 'music.drum',
    parts: [
      ...[0, 1, 2].map((i) => box(`leg${i}`, [0.13 * Math.cos((i * 2 * Math.PI) / 3), 0, 0.13 * Math.sin((i * 2 * Math.PI) / 3)], [0.03, 0.05, 0.03], 'prop.med.chrome')),
      cyl('stand', 6, [0, 0, 0], [0.03, 0.5, 0.03], 'prop.med.chrome'),
      cyl('shell', 12, [0, 0.5, 0], [0.33, 0.15, 0.33], 'prop.amen.red'),
      cyl('rimLow', 12, [0, 0.5, 0], [0.335, 0.02, 0.335], 'prop.med.chrome', nd),
      cyl('head', 12, [0, 0.65, 0], [0.32, 0.01, 0.32], 'prop.med.paper', nd),
      cyl('rimTop', 12, [0, 0.64, 0], [0.335, 0.025, 0.335], 'prop.med.chrome', nd),
      ...[-0.04, 0.04].map((x, i) => box(`stick${i}`, [x, 0.665, -0.02], [0.015, 0.015, 0.28], 'prop.lodge.wood', { ...nd, rot: [0, 0.3 - i * 0.5, 0] })),
    ],
    ...SMALL,
  }
}

/** A music stand: a tripod foot, a post and a tilted desk with sheet music. */
export function musicStand(): EntityDef {
  return {
    def: 'music.stand',
    parts: [
      ...[0, 1, 2].map((i) => box(`leg${i}`, [0.12 * Math.cos((i * 2 * Math.PI) / 3 + 0.5), 0, 0.12 * Math.sin((i * 2 * Math.PI) / 3 + 0.5)], [0.03, 0.04, 0.03], 'prop.med.dark')),
      cyl('post', 6, [0, 0, 0], [0.025, 1.05, 0.025], 'prop.med.dark'),
      box('desk', [0, 1.0, 0], [0.3, 0.2, 0.02], 'prop.med.dark', nd),
      box('sheet', [0, 1.03, -0.012], [0.24, 0.16, 0.005], 'prop.med.paper', nd),
    ],
    ...SMALL,
  }
}

export const MUSIC_BASE: readonly EntityDef[] = [piano(), pianoStool(), chimes(), violin(), drum(), musicStand()]

/** Gallery entries (place `gate`: deck 1). */
export const MUSIC_PROPS: readonly { info: PropInfo; make: () => EntityDef }[] = [
  { info: { def: 'music.piano', title: 'Upright piano', place: 'gate', why: 'Owner O97: the workshop becomes a music room for his profession, a composer; a piano first.' }, make: piano },
  { info: { def: 'music.chimes', title: 'Tubular chimes', place: 'gate', why: 'Owner O97: "a piano, tubes …".' }, make: chimes },
  { info: { def: 'music.violin', title: 'Violin on its stand', place: 'gate', why: 'O97: a string instrument (his own, Mozart played the violin).' }, make: violin },
  { info: { def: 'music.drum', title: 'Snare drum', place: 'gate', why: 'O97: a drum, the rhythm source.' }, make: drum },
  { info: { def: 'music.stand', title: 'Music stand', place: 'gate', why: 'O97: a composer\'s room keeps its sheets on stands.' }, make: musicStand },
]
