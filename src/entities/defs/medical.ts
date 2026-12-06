/**
 * The medical suite's props (scene detail grade slice 1, plan `docs/plans/scene-detail-grade.md` §3): the lab
 * (room-ne-a) at the base grade. Two groups:
 *  - **skins**: the bed bay the Opening plays in (bed, monitor, IV pole, cabinet, exam table, curtain), drawn over the
 *    lab dressing's boxes (`venueDressings.lab()`), which keep colliding and closing nav cells exactly as before. A skin
 *    never collides (collider 'none'): it fits the box it covers, and the box is the collider.
 *  - **base**: what a medical suite holds for its purpose: the Doctor's desk (computer, her morning mug, papers, lamp),
 *    an instrument trolley with its small instruments, a wall counter with a sink, a shelf unit, a stool, a bin.
 *    Colliders by the size rule (`station/rooms/solve.ts` `sizeCollider`).
 *
 * Art: P1 palette slots only (`prop.med.*`), P2 no accent, P4 detail as geometry (faceted cylinders, chamfered boxes
 * through the prop look, kit lathes shared by kind: one cup profile, one bottle profile). Front = local −z. Units m.
 * Every look and size is `[proposal]`.
 */
import type { EntityDef, Part, Vec3 } from '../types'
import type { PropInfo } from './stationProps'

const box = (name: string, at: Vec3, size: Vec3, slot: string, o: Partial<Part> = {}): Part => ({ name, prim: { kind: 'box' }, at, size, slot, ...o })
const cyl = (name: string, segments: 6 | 8 | 12, at: Vec3, size: Vec3, slot: string, o: Partial<Part> = {}): Part => ({ name, prim: { kind: 'cylinder', segments }, at, size, slot, ...o })
const corners = (hx: number, hz: number) => ([[-1, -1], [1, -1], [-1, 1], [1, 1]] as const).map(([sx, sz]) => [sx * hx, sz * hz] as const)

/** One cup profile for every mug in the station (one batch), one bottle profile for every bottle. */
export const CUP_PROFILE: readonly (readonly [number, number])[] = [[0.0, 0], [0.42, 0], [0.46, 0.08], [0.5, 1], [0.44, 1], [0.4, 0.12], [0.0, 0.12]]
export const BOTTLE_PROFILE: readonly (readonly [number, number])[] = [[0.0, 0], [0.5, 0], [0.5, 0.62], [0.24, 0.78], [0.2, 0.92], [0.24, 1], [0.0, 1]]
const cup = (name: string, at: Vec3, d: number, h: number, slot: string, o: Partial<Part> = {}): Part => ({ name, prim: { kind: 'lathe', sides: 9, profile: CUP_PROFILE }, at, size: [d, h, d], slot, ...o })
const bottle = (name: string, at: Vec3, d: number, h: number, slot: string, o: Partial<Part> = {}): Part => ({ name, prim: { kind: 'lathe', sides: 7, profile: BOTTLE_PROFILE }, at, size: [d, h, d], slot, ...o })

const SKIN = { collider: { mode: 'none' as const }, instancing: 'batch' as const, note: '[proposal] skin over venueDressings.lab()' }
const v = { collide: false }

// ─── Skins (the Opening's bed bay) ──────────────────────────────────────────────────────────────────────────────────

/** Hospital bed over the 1.0 × 2.1 × 0.6 box (long along z, the head at +z): wheeled frame, mattress, pillow, blanket, head and foot boards. */
export function medBed(): EntityDef {
  return {
    def: 'med.bed',
    parts: [
      ...corners(0.4, 0.92).map(([x, z], i) => cyl(`wheel${i}`, 8, [x, 0, z], [0.1, 0.1, 0.1], 'prop.med.dark')),
      box('chassis', [0, 0.1, 0], [0.86, 0.16, 1.96], 'prop.med.frame'),
      box('deck', [0, 0.26, 0], [0.96, 0.08, 2.02], 'prop.med.frame'),
      box('mattress', [0, 0.34, 0.05], [0.94, 0.16, 1.9], 'lab.bed'),
      box('pillow', [0, 0.5, 0.75], [0.7, 0.12, 0.38], 'lab.pillow'),
      box('blanket', [0, 0.5, -0.3], [0.97, 0.05, 1.3], 'lab.blanket'),
      box('blanketFold', [0, 0.5, 0.31], [0.97, 0.08, 0.1], 'lab.blanket'),
      box('head', [0, 0.26, 1.0], [1.0, 0.62, 0.05], 'prop.med.panel'),
      box('foot', [0, 0.26, -1.0], [1.0, 0.36, 0.05], 'prop.med.panel'),
      box('footRail', [0, 0.6, -1.0], [1.0, 0.04, 0.07], 'prop.med.chrome'),
      box('railL', [-0.49, 0.5, 0.35], [0.03, 0.1, 0.9], 'prop.med.chrome'),
      box('railR', [0.49, 0.5, 0.35], [0.03, 0.1, 0.9], 'prop.med.chrome'),
      box('chart', [0, 0.36, -1.04], [0.3, 0.22, 0.02], 'prop.med.paper'),
    ],
    ...SKIN,
  }
}

/** Patient monitor on a wheeled pole over the 0.4 × 1.4 stand and its 0.6 × 0.4 screen (screen faces −z). */
export function medMonitor(): EntityDef {
  return {
    def: 'med.monitor-stand',
    parts: [
      ...corners(0.15, 0.15).map(([x, z], i) => cyl(`caster${i}`, 6, [x, 0, z], [0.07, 0.06, 0.07], 'prop.med.dark')),
      box('foot', [0, 0.06, 0], [0.38, 0.05, 0.38], 'prop.med.frame'),
      cyl('pole', 6, [0, 0.11, 0], [0.05, 1.29, 0.05], 'prop.med.chrome'),
      box('basket', [0, 0.9, -0.1], [0.24, 0.12, 0.14], 'prop.med.frame'),
      box('housing', [0, 1.4, 0.0], [0.6, 0.4, 0.1], 'lab.monitorStand'),
      box('screen', [0, 1.44, -0.055], [0.5, 0.3, 0.02], 'lab.monitorScreen', { shader: 'unlit' }),
      box('trace', [0, 1.55, -0.067], [0.42, 0.015, 0.01], 'prop.med.trace', { shader: 'unlit' }),
      box('handle', [0, 1.8, 0.0], [0.3, 0.03, 0.04], 'prop.med.dark'),
    ],
    ...SKIN,
  }
}

/** IV pole over the 0.1 × 2.0 box: star foot, pole, hook bar, a bag and its line. */
export function medIvPole(): EntityDef {
  return {
    def: 'med.iv-pole',
    parts: [
      ...[0, 1, 2, 3, 4].map((i) => box(`leg${i}`, [0.14 * Math.cos((i * 2 * Math.PI) / 5), 0.03, 0.14 * Math.sin((i * 2 * Math.PI) / 5)], [0.05, 0.04, 0.05], 'prop.med.dark')),
      cyl('hub', 6, [0, 0.02, 0], [0.12, 0.06, 0.12], 'prop.med.frame'),
      cyl('pole', 6, [0, 0.08, 0], [0.03, 1.92, 0.03], 'prop.med.chrome'),
      box('hooks', [0, 1.88, 0], [0.3, 0.02, 0.02], 'prop.med.chrome'),
      box('bag', [0.1, 1.55, 0], [0.12, 0.22, 0.04], 'prop.med.bag', { shader: 'glass', opacity: 0.55 }),
      box('line', [0.1, 0.9, 0], [0.008, 0.65, 0.008], 'prop.med.bag'),
    ],
    ...SKIN,
  }
}

/** Medical cabinet over the 1.2 × 1.2 × 1.8 box and its cross (front −z): plinth, glazed upper doors, solid lower doors, handles. */
export function medCabinet(): EntityDef {
  return {
    def: 'med.cabinet',
    parts: [
      box('plinth', [0, 0, 0], [1.16, 0.08, 1.16], 'prop.med.dark'),
      box('body', [0, 0.08, 0], [1.2, 1.7, 1.2], 'lab.cabinet'),
      box('crown', [0, 1.74, 0], [1.24, 0.06, 1.24], 'prop.med.panel'),
      box('doorL', [-0.3, 0.14, -0.605], [0.56, 0.7, 0.02], 'prop.med.panel'),
      box('doorR', [0.3, 0.14, -0.605], [0.56, 0.7, 0.02], 'prop.med.panel'),
      box('glassL', [-0.3, 0.9, -0.605], [0.54, 0.76, 0.015], 'prop.med.glass', { shader: 'glass', opacity: 0.45 }),
      box('glassR', [0.3, 0.9, -0.605], [0.54, 0.76, 0.015], 'prop.med.glass', { shader: 'glass', opacity: 0.45 }),
      ...[0.3, 0.6].map((y, i) => box(`shelfLine${i}`, [0, 0.9 + y, -0.6], [1.1, 0.02, 0.02], 'prop.med.frame')),
      ...[-0.04, 0.04].map((x, i) => box(`handle${i}`, [x, 0.5, -0.625], [0.02, 0.14, 0.02], 'prop.med.chrome')),
      box('crossV', [0, 1.3, -0.62], [0.09, 0.3, 0.02], 'lab.cross'),
      box('crossH', [0, 1.405, -0.62], [0.3, 0.09, 0.02], 'lab.cross'),
    ],
    ...SKIN,
  }
}

/** Examination couch over the 2.0 × 0.9 × 0.9 box (long along x): pedestal, padded top, a raised head end, paper roll (no step: it would stand outside the box). */
export function medExamTable(): EntityDef {
  return {
    def: 'med.exam-table',
    parts: [
      box('foot', [0, 0, 0], [1.4, 0.06, 0.6], 'prop.med.dark'),
      box('pedestal', [0, 0.06, 0], [0.9, 0.58, 0.4], 'prop.med.frame'),
      box('drawer', [0, 0.2, -0.205], [0.7, 0.24, 0.02], 'prop.med.panel'),
      box('frame', [0, 0.64, 0], [2.0, 0.08, 0.86], 'prop.med.frame'),
      box('pad', [-0.15, 0.72, 0], [1.66, 0.1, 0.84], 'lab.examTable'),
      box('headPad', [0.83, 0.72, 0], [0.32, 0.17, 0.84], 'lab.examTable'),
      box('paper', [-0.15, 0.82, 0], [1.6, 0.01, 0.5], 'prop.med.paper'),
      cyl('roll', 8, [-0.98, 0.7, 0], [0.12, 0.12, 0.5], 'prop.med.paper'),
    ],
    ...SKIN,
  }
}

/** The bay's curtain, drawn back: a rail stand and bunched folds over the 0.5 × 0.4 × 2.0 box. */
export function medCurtain(): EntityDef {
  return {
    def: 'med.curtain',
    parts: [
      box('foot', [0, 0, 0], [0.48, 0.04, 0.38], 'prop.med.dark'),
      cyl('post', 6, [0.2, 0.04, 0], [0.04, 1.96, 0.04], 'prop.med.chrome'),
      box('rail', [0, 1.94, 0], [0.5, 0.04, 0.05], 'prop.med.chrome'),
      ...[-0.17, -0.07, 0.03, 0.12].map((x, i) => cyl(`fold${i}`, 6, [x, 0.12, (i % 2 ? 1 : -1) * 0.05], [0.13, 1.8, 0.13], 'lab.curtain')),
    ],
    ...SKIN,
  }
}

// ─── Base grade ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** The Doctor's desk: a top, a drawer pedestal on the right, a modesty panel, slim legs on the left. */
export function medDesk(): EntityDef {
  return {
    def: 'med.desk',
    parts: [
      box('top', [0, 0.72, 0], [1.4, 0.04, 0.7], 'prop.med.wood'),
      box('pedestal', [0.45, 0, 0], [0.44, 0.72, 0.64], 'prop.med.panel'),
      ...[0.12, 0.34, 0.56].map((y, i) => box(`drawer${i}`, [0.45, y, -0.325], [0.38, 0.17, 0.02], 'prop.med.frame')),
      ...[0.2, 0.42, 0.64].map((y, i) => box(`pull${i}`, [0.45, y, -0.34], [0.12, 0.02, 0.02], 'prop.med.chrome')),
      box('legFL', [-0.66, 0, -0.3], [0.05, 0.72, 0.05], 'prop.med.frame'),
      box('legBL', [-0.66, 0, 0.3], [0.05, 0.72, 0.05], 'prop.med.frame'),
      box('modesty', [-0.1, 0.3, 0.3], [1.1, 0.38, 0.02], 'prop.med.panel'),
    ],
    collider: { mode: 'bounds' },
    instancing: 'batch',
    note: '[proposal] slice 1',
  }
}

/** Swivel chair: five-star foot, gas stem, seat, back. Faces −z. */
export function medChair(): EntityDef {
  return {
    def: 'med.chair',
    parts: [
      ...[0, 1, 2, 3, 4].map((i) => box(`leg${i}`, [0.2 * Math.cos((i * 2 * Math.PI) / 5), 0.03, 0.2 * Math.sin((i * 2 * Math.PI) / 5)], [0.06, 0.04, 0.06], 'prop.med.dark')),
      cyl('hub', 6, [0, 0.02, 0], [0.1, 0.06, 0.1], 'prop.med.dark'),
      cyl('stem', 6, [0, 0.08, 0], [0.05, 0.36, 0.05], 'prop.med.chrome'),
      box('seat', [0, 0.44, 0], [0.48, 0.07, 0.46], 'prop.med.seat'),
      box('backPost', [0, 0.5, 0.2], [0.05, 0.25, 0.04], 'prop.med.dark'),
      box('back', [0, 0.72, 0.22], [0.44, 0.34, 0.06], 'prop.med.seat'),
    ],
    collider: { mode: 'bounds' },
    instancing: 'batch',
    note: '[proposal] slice 1',
  }
}

/** A desk computer: monitor on a foot and a keyboard in front of it (sits on a desk top; screen faces −z). */
export function medComputer(): EntityDef {
  return {
    def: 'med.computer',
    parts: [
      box('foot', [0, 0, 0.08], [0.22, 0.02, 0.16], 'prop.med.dark'),
      box('neck', [0, 0.02, 0.12], [0.05, 0.14, 0.03], 'prop.med.dark'),
      box('monitor', [0, 0.12, 0.1], [0.52, 0.32, 0.04], 'prop.med.dark'),
      box('screen', [0, 0.14, 0.078], [0.48, 0.28, 0.01], 'prop.med.screen', { shader: 'unlit' }),
      box('keyboard', [0, 0, -0.14], [0.42, 0.02, 0.13], 'prop.med.panel'),
      box('mouse', [0.3, 0, -0.14], [0.05, 0.02, 0.08], 'prop.med.panel'),
    ],
    collider: { mode: 'bounds' },
    instancing: 'batch',
    note: '[proposal] slice 1',
  }
}

/** The computer's tower, under the desk. */
export function medTower(): EntityDef {
  return {
    def: 'med.tower',
    parts: [box('case', [0, 0, 0], [0.19, 0.42, 0.42], 'prop.med.dark'), box('bay', [0, 0.3, -0.211], [0.14, 0.04, 0.01], 'prop.med.chrome'), cyl('power', 6, [0, 0.36, -0.211], [0.02, 0.02, 0.01], 'prop.med.trace', { shader: 'unlit' })],
    collider: { mode: 'bounds' },
    instancing: 'batch',
    note: '[proposal] slice 1',
  }
}

/** The Doctor's morning mug (owner O6, 2026-12-04): the station's one cup profile, a handle, coffee in it. */
export function medMug(): EntityDef {
  return {
    def: 'med.mug',
    parts: [cup('cup', [0, 0, 0], 0.085, 0.1, 'prop.med.mug'), box('handle', [0.05, 0.025, 0], [0.025, 0.055, 0.012], 'prop.med.mug'), cyl('coffee', 8, [0, 0.082, 0], [0.07, 0.006, 0.07], 'prop.med.coffee')],
    collider: { mode: 'none' },
    instancing: 'batch',
    note: '[proposal] slice 1; story: the Doctor reaches for it (O6)',
  }
}

/** Case papers on a clipboard. */
export function medPapers(): EntityDef {
  return {
    def: 'med.papers',
    parts: [box('clip', [0, 0, 0], [0.23, 0.012, 0.32], 'prop.med.wood'), box('stack', [0, 0.012, -0.005], [0.21, 0.03, 0.29], 'prop.med.paper'), box('top', [0.01, 0.042, -0.01], [0.2, 0.004, 0.28], 'prop.med.paperB', { rot: [0, 0.08, 0] })],
    collider: { mode: 'none' },
    instancing: 'batch',
    note: '[proposal] slice 1',
  }
}

/** Desk lamp: round foot, upright, a cone shade over the work. */
export function medLamp(): EntityDef {
  return {
    def: 'med.desk-lamp',
    parts: [cyl('foot', 8, [0, 0, 0], [0.14, 0.03, 0.14], 'prop.med.dark'), box('arm', [0, 0.03, 0], [0.025, 0.38, 0.025], 'prop.med.chrome'), box('reach', [0, 0.39, -0.08], [0.025, 0.025, 0.18], 'prop.med.chrome'), { name: 'shade', prim: { kind: 'cone', segments: 8 }, at: [0, 0.3, -0.17], size: [0.16, 0.12, 0.16], slot: 'prop.med.lampShade' }],
    collider: { mode: 'none' },
    instancing: 'batch',
    note: '[proposal] slice 1',
  }
}

/** Instrument trolley: two trays on four posts and casters, a rail along the back; small instruments stand on `top`. */
export function medTrolley(): EntityDef {
  return {
    def: 'med.trolley',
    parts: [
      ...corners(0.3, 0.18).map(([x, z], i) => cyl(`caster${i}`, 6, [x, 0, z], [0.06, 0.06, 0.06], 'prop.med.dark')),
      ...corners(0.3, 0.18).map(([x, z], i) => box(`post${i}`, [x, 0.06, z], [0.03, 0.84, 0.03], 'prop.med.chrome')),
      box('lower', [0, 0.26, 0], [0.66, 0.03, 0.42], 'prop.med.frame'),
      box('upper', [0, 0.86, 0], [0.68, 0.03, 0.44], 'prop.med.frame'),
      box('lip', [0, 0.89, 0.21], [0.68, 0.04, 0.02], 'prop.med.chrome'),
      box('drape', [0, 0.89, 0], [0.6, 0.005, 0.38], 'prop.med.drape'),
      box('box', [0.15, 0.29, 0], [0.22, 0.12, 0.3], 'prop.med.paperB'),
    ],
    collider: { mode: 'bounds' },
    instancing: 'batch',
    anchors: { top: [0, 0.895, 0] },
    note: '[proposal] slice 1',
  }
}

/** Kidney dish with a swab in it. */
export function medDish(): EntityDef {
  return { def: 'med.dish', parts: [cyl('dish', 8, [0, 0, 0], [0.22, 0.035, 0.12], 'prop.med.chrome'), box('swab', [0.03, 0.035, 0], [0.04, 0.012, 0.03], 'prop.med.paper')], collider: { mode: 'none' }, instancing: 'batch', note: '[proposal] slice 1' }
}

/** Scissors, forceps and a syringe laid side by side. */
export function medInstruments(): EntityDef {
  return {
    def: 'med.instruments',
    parts: [
      box('scissorA', [-0.06, 0, 0], [0.012, 0.006, 0.15], 'prop.med.chrome', { rot: [0, 0.12, 0] }),
      box('scissorB', [-0.05, 0, 0], [0.012, 0.006, 0.15], 'prop.med.chrome', { rot: [0, -0.12, 0] }),
      box('forceps', [0, 0, 0], [0.01, 0.006, 0.13], 'prop.med.chrome'),
      cyl('syringe', 6, [0.06, 0, 0], [0.018, 0.12, 0.018], 'prop.med.glass', { rot: [Math.PI / 2, 0, 0] }),
      box('plunger', [0.06, 0.0, 0.07], [0.006, 0.006, 0.05], 'prop.med.dark'),
    ],
    collider: { mode: 'none' },
    instancing: 'batch',
    note: '[proposal] slice 1',
  }
}

/** A medicine bottle (the station's one bottle profile) with a cap. */
export function medBottle(slot = 'prop.med.bottle'): EntityDef {
  return { def: slot === 'prop.med.bottle' ? 'med.bottle' : 'med.bottle.amber', parts: [bottle('bottle', [0, 0, 0], 0.06, 0.13, slot), cyl('cap', 6, [0, 0.13, 0], [0.03, 0.02, 0.03], 'prop.med.dark')], collider: { mode: 'none' }, instancing: 'batch', note: '[proposal] slice 1' }
}

/** Wall counter with a sink, base cupboards and wall cupboards above (back to the wall at +z). */
export function medCounter(): EntityDef {
  return {
    def: 'med.counter',
    parts: [
      box('kick', [0, 0, 0.02], [1.76, 0.1, 0.54], 'prop.med.dark'),
      box('base', [0, 0.1, 0], [1.8, 0.78, 0.6], 'prop.med.panel'),
      ...[-0.6, 0, 0.6].map((x, i) => box(`door${i}`, [x, 0.16, -0.305], [0.56, 0.66, 0.02], 'lab.cabinet')),
      ...[-0.36, 0.06, 0.48].map((x, i) => box(`pull${i}`, [x, 0.72, -0.32], [0.1, 0.02, 0.02], 'prop.med.chrome')),
      box('worktop', [0, 0.88, 0], [1.84, 0.04, 0.62], 'prop.med.worktop'),
      box('basin', [-0.45, 0.9, -0.02], [0.5, 0.02, 0.38], 'prop.med.chrome'),
      cyl('tap', 6, [-0.45, 0.92, 0.2], [0.03, 0.26, 0.03], 'prop.med.chrome'),
      box('spout', [-0.45, 1.15, 0.12], [0.025, 0.025, 0.16], 'prop.med.chrome'),
      box('splash', [0, 0.92, 0.29], [1.84, 0.4, 0.02], 'prop.med.worktop'),
      box('wall', [0, 1.5, 0.13], [1.8, 0.68, 0.34], 'lab.cabinet'),
      ...[-0.45, 0.45].map((x, i) => box(`wallDoor${i}`, [x, 1.53, -0.045], [0.86, 0.62, 0.02], 'prop.med.panel')),
    ],
    collider: { mode: 'bounds' },
    instancing: 'batch',
    anchors: { top: [0.3, 0.9, -0.05] },
    note: '[proposal] slice 1',
  }
}

/** Glove dispenser box (stands on a counter). */
export function medGloves(): EntityDef {
  return { def: 'med.gloves', parts: [box('box', [0, 0, 0], [0.25, 0.08, 0.13], 'prop.med.gloveBox'), box('glove', [0, 0.08, -0.02], [0.08, 0.012, 0.05], 'prop.med.glove')], collider: { mode: 'none' }, instancing: 'batch', note: '[proposal] slice 1' }
}

/** Sharps bin: a yellow box with a darker lid. */
export function medSharps(): EntityDef {
  return { def: 'med.sharps', parts: [box('bin', [0, 0, 0], [0.16, 0.2, 0.12], 'prop.med.sharps'), box('lid', [0, 0.2, 0], [0.17, 0.03, 0.13], 'prop.med.sharpsLid')], collider: { mode: 'none' }, instancing: 'batch', note: '[proposal] slice 1' }
}

/** Open shelf unit with boxed supplies and bottles on its boards (back to the wall at +z). */
export function medShelf(): EntityDef {
  const W = [0.22, 0.16, 0.26, 0.18, 0.2] as const
  const parts: Part[] = [
    box('sideL', [-0.49, 0, 0], [0.03, 1.9, 0.4], 'prop.med.frame'),
    box('sideR', [0.49, 0, 0], [0.03, 1.9, 0.4], 'prop.med.frame'),
    box('back', [0, 0, 0.19], [1.0, 1.9, 0.02], 'prop.med.panel'),
    ...[0.05, 0.5, 0.95, 1.4, 1.87].map((y, i) => box(`board${i}`, [0, y, 0], [0.96, 0.03, 0.38], 'prop.med.frame')),
  ]
  // A fixed pattern of supply boxes and bottles per board (P4 detail; no randomness).
  ;[0.08, 0.53, 0.98, 1.43].forEach((y, lv) => {
    let x = -0.42
    for (let k = 0; k < 4; k++) {
      const w = W[(k + lv) % W.length]
      if ((k + lv) % 4 === 3) parts.push(bottle(`b${lv}${k}`, [x + 0.04, y, -0.04], 0.07, 0.16, lv % 2 ? 'prop.med.bottle' : 'prop.med.amber', v))
      else parts.push(box(`s${lv}${k}`, [x + w / 2, y, 0], [w - 0.02, 0.18 + 0.04 * ((k + lv) % 3), 0.28], (k + lv) % 2 ? 'prop.med.paperB' : 'prop.med.box', v))
      x += w + 0.02
    }
  })
  return { def: 'med.shelf', parts, collider: { mode: 'bounds' }, instancing: 'batch', note: '[proposal] slice 1' }
}

/** Round stool on a five-star foot. */
export function medStool(): EntityDef {
  return {
    def: 'med.stool',
    parts: [
      ...[0, 1, 2, 3, 4].map((i) => box(`leg${i}`, [0.17 * Math.cos((i * 2 * Math.PI) / 5), 0.03, 0.17 * Math.sin((i * 2 * Math.PI) / 5)], [0.05, 0.04, 0.05], 'prop.med.dark')),
      cyl('stem', 6, [0, 0.03, 0], [0.05, 0.5, 0.05], 'prop.med.chrome'),
      cyl('seat', 8, [0, 0.53, 0], [0.4, 0.07, 0.4], 'prop.med.seat'),
    ],
    collider: { mode: 'bounds' },
    instancing: 'batch',
    note: '[proposal] slice 1',
  }
}

/** Pedal bin. */
export function medBin(): EntityDef {
  return { def: 'med.bin', parts: [cyl('body', 8, [0, 0, 0], [0.36, 0.46, 0.36], 'prop.med.panel'), cyl('lid', 8, [0, 0.46, 0], [0.37, 0.03, 0.37], 'prop.med.dark'), box('pedal', [0, 0, -0.2], [0.12, 0.03, 0.06], 'prop.med.dark')], collider: { mode: 'bounds' }, instancing: 'batch', note: '[proposal] slice 1' }
}

// ─── Infirmary (slice 4): the bay's kinds as furniture of their own (no box under them, so they collide) ────────────

/** A ward bed: the hospital bed's parts, colliding. */
export function medWardBed(): EntityDef {
  return { ...medBed(), def: 'med.ward-bed', collider: { mode: 'bounds' }, note: '[proposal] slice 4: the bay\'s bed as a ward bed' }
}

/** A drip stand: the IV pole's parts, visual only by the size rule (a thin pole). */
export function medDrip(): EntityDef {
  return { ...medIvPole(), def: 'med.drip', collider: { mode: 'none' }, note: '[proposal] slice 4: the bay\'s IV pole at a ward bed' }
}

export const MED_WARD: readonly EntityDef[] = [medWardBed(), medDrip()]

// ─── The set ────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Skins: drawn over the lab dressing's boxes (they keep colliding). Exempt from the size rule for that reason. */
export const MED_SKINS: readonly EntityDef[] = [medBed(), medMonitor(), medIvPole(), medCabinet(), medExamTable(), medCurtain()]

export const MED_BASE: readonly EntityDef[] = [medDesk(), medChair(), medComputer(), medTower(), medMug(), medPapers(), medLamp(), medTrolley(), medDish(), medInstruments(), medBottle(), medBottle('prop.med.amber'), medCounter(), medGloves(), medSharps(), medShelf(), medStool(), medBin()]

/** Gallery entries (the asset gallery shows them after the station props). */
export const MED_PROPS: readonly { info: PropInfo; make: () => EntityDef }[] = [
  { info: { def: 'med.bed', title: 'Hospital bed (skin)', place: 'lab', why: 'The Opening wakes him on it; the toy box read as a block (owner O6).' }, make: medBed },
  { info: { def: 'med.monitor-stand', title: 'Patient monitor (skin)', place: 'lab', why: 'The bed bay\'s monitor; a pole, a housing and a lit trace instead of two boxes.' }, make: medMonitor },
  { info: { def: 'med.iv-pole', title: 'IV pole (skin)', place: 'lab', why: 'The bed bay\'s drip; star foot, hooks, a bag.' }, make: medIvPole },
  { info: { def: 'med.cabinet', title: 'Medical cabinet (skin)', place: 'lab', why: 'The lab\'s storage, glazed above, with its cross.' }, make: medCabinet },
  { info: { def: 'med.exam-table', title: 'Examination couch (skin)', place: 'lab', why: 'The exam table, padded, with its paper roll.' }, make: medExamTable },
  { info: { def: 'med.curtain', title: 'Bay curtain (skin)', place: 'lab', why: 'The curtain drawn back to the bay\'s side (Opening pass S-A).' }, make: medCurtain },
  { info: { def: 'med.desk', title: 'Doctor\'s desk', place: 'lab', why: 'A medical suite has a desk for its doctor (owner O6: desk, chair, computer).' }, make: medDesk },
  { info: { def: 'med.chair', title: 'Desk chair', place: 'lab', why: 'Owner O6: a chair at the desk.' }, make: medChair },
  { info: { def: 'med.computer', title: 'Desk computer', place: 'lab', why: 'Owner O6: a computer on the desk.' }, make: medComputer },
  { info: { def: 'med.mug', title: 'The Doctor\'s mug', place: 'lab', why: 'Owner O6: the Doctor\'s morning mug.' }, make: medMug },
  { info: { def: 'med.trolley', title: 'Instrument trolley', place: 'lab', why: 'Owner O6: small instruments expected in a medical suite.' }, make: medTrolley },
  { info: { def: 'med.counter', title: 'Counter with sink', place: 'lab', why: 'A medical suite washes hands: sink, cupboards, wall cupboards.' }, make: medCounter },
  { info: { def: 'med.shelf', title: 'Supply shelf', place: 'lab', why: 'Boxed supplies and bottles: the room\'s stock.' }, make: medShelf },
]
