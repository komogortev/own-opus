/**
 * Since Q130 (owner 2026-12-05, "A, all doors") the station draws every door in the SLAB style (`slabFrame`,
 * `slabLeaf`, below): the dress names the space and picks only the light and accent. The period looks described next
 * stay for the asset gallery's before/after (`door`, `decoDoor`; `style = 'period'`).
 *
 * The sliding door's dresses (Q84, Q89 settled 2026-12-05; style guide `docs/ART-STYLE-OBJECTS.md` §1, §7): one slider,
 * three looks, picked per door by the space it opens into (`station/doorDress.ts`).
 *
 *  - **station** (the station template): the lab and the technical spaces. A panel-white frame with dark reveals, cut
 *    upper corners, a light line over the opening, an access panel with a status lamp, the section plate (Q85); grey
 *    leaves with a window cut and the section foot band.
 *  - **deco** (the 1920s dressing the professor orders over the clone's territory, Q86, Q89): a pale stone surround on
 *    a dark marble skirting, fluted dark-marble pilasters on stone plinths, a dark lintel under a stepped crown with
 *    brass edges, stepped upper corners, a lit cornice; green marble leaves with a brass inlay frame, a stepped window
 *    and a dark kick band. No section code (the register shows no function codes but the safety ones).
 *  - **glass**: today's pale glass leaves and slim header, kept for the public hall's pavilions (Q84).
 *
 * Both dresses keep the safety codes' meaning (§2c): `locked` turns the line and the lamp red and adds the alarm bar;
 * `fire` turns the leaves fire orange with hazard bands and FIRE / DOOR, whatever the dress.
 *
 * The parts split the way the live door needs them: `doorFrame` is static (an `EntityWorld` batch in the station),
 * `doorLeaf` is one leaf in door coordinates, shut (the station's `DoorView` slides and clips it), and `doorLamp` is the
 * one part whose colour changes at run time (the status lamp). The gallery defs (`door`, `decoDoor`) put the three
 * together per state. Front = local −z (the street side), the opening centred on x = 0, base at y = 0.
 */
import type { EntityDef, Part, Vec3 } from '../types'
import { BASE, CODES, box, ext, glass, glow, hazardBand, nd, shell, stencil, type SectionCode } from './templateKit'

export type DoorState = 'open' | 'closed' | 'fire' | 'locked'
export type DoorDress = 'station' | 'deco' | 'glass'

export const DOOR_W = 2.5 // the station's door gap (`station/pavilions.ts` DOOR_W)
export const DOOR_H = 3 // the leaf height (`station/doors.ts` DOOR_LEAF_H)
const LEAF_T = 0.08
const JAMB = 0.32
const WALL_D = 0.3
/** The gallery's wall stub each side (so the frame reads in its wall); the live doors sit in glass, `LIVE_STUB`. */
const GALLERY_STUB = 0.9
export const LIVE_STUB = 0.6
const fz = -WALL_D / 2 // the wall's front face

/**
 * The door style the station draws (owner 2026-12-05, interior pass I1, Q130: "A, all doors"): `slab` = the frameless
 * glass slider with a light strip, on every door; `period` = the three dresses of the roll-out (Q84, Q89), kept for the
 * asset gallery's before/after. The dress still names the space; in the slab style it picks only the light and accent.
 */
export type DoorStyle = 'slab' | 'period'
export const LIVE_DOOR_STYLE: DoorStyle = 'slab'

/** The slab door's light per dress `[proposal]`: technical cyan (passage), territory warm white with one brass line, public cool white. */
export const SLAB_LIGHT: Readonly<Record<DoorDress, string>> = { station: 'tmpl.glow.cyan', deco: 'tmpl.glow.warm', glass: 'tmpl.glow.white' }
/** The slab door's slim status pillar beside the right jamb (frame-local x of its centre past the half-opening, its width). */
/** The slab leaf's smoked glass opacity (owner 2026-12-05, after the Q130 shots: "raise the glass opacity to 0.7"; was 0.55). */
export const SLAB_SMOKE_OPACITY = 0.7
const PILLAR_X = 0.26
const PILLAR_W = 0.12
/** The pillar and the section plate stand this far in front of the door line, m: clear of a solid wall's face (0.15 m in a 0.3 m wall) and of the glass. */
const PILLAR_Z = -0.2
/** The jamb fins and the head: dark, slim, as deep as the leaves' track. */
const FIN_W = 0.08
const TRACK_D = 0.16
const HEAD_H = 0.14

/**
 * The slab frame: no stub wall (the door is a cut in the pavilion's glass): two slim dark fins, a recessed head with a
 * light strip along its front (red in alarm), a dark threshold with a lit edge (fire edge in alarm), the status pillar
 * (its lamp band is `doorLamp`); the territory adds one brass line under the strip (Q89's cue), the station dress its
 * section plate on the head (Q85).
 */
function slabFrame(dress: DoorDress, o: FrameOpts): Part[] {
  const half = o.width / 2
  const light = o.alarm ? 'tmpl.glow.red' : SLAB_LIGHT[dress]
  const front = -TRACK_D / 2
  const px = half + PILLAR_X
  const parts: Part[] = [
    box('finL', [-(half + FIN_W / 2), 0, 0], [FIN_W, DOOR_H + HEAD_H, TRACK_D], 'tmpl.recess'),
    box('finR', [half + FIN_W / 2, 0, 0], [FIN_W, DOOR_H + HEAD_H, TRACK_D], 'tmpl.recess'),
    box('head', [0, DOOR_H, 0], [o.width + 2 * FIN_W, HEAD_H, TRACK_D], 'tmpl.recess'),
    box('headStrip', [0, DOOR_H + 0.05, front - 0.006], [o.width + 2 * FIN_W - 0.06, 0.035, 0.012], light, glow),
    box('threshold', [0, 0, 0], [o.width + 2 * FIN_W, 0.012, 0.5], 'tmpl.recess', nd),
    box('thresholdEdge', [0, 0, -0.26], [o.width, 0.014, 0.03], o.alarm ? 'tmpl.code.fire' : light, o.alarm ? nd : glow),
    box('pillar', [px, 0, PILLAR_Z], [PILLAR_W, DOOR_H + HEAD_H, PILLAR_W], 'tmpl.recess'),
    box('pillarSlot', [px, 0.95, PILLAR_Z - PILLAR_W / 2 - 0.004], [0.05, 0.012, 0.008], 'tmpl.metal', nd),
  ]
  if (dress === 'deco') parts.push(box('brassLine', [0, DOOR_H + 0.012, front - 0.008], [o.width + 2 * FIN_W, 0.018, 0.012], 'tmpl.deco.brass', nd))
  if (o.code) {
    // the section plate on the head, left of centre, its code as a stencil (Q85)
    const cx = -half + 0.3
    parts.push(box('codePlate', [cx, DOOR_H + HEAD_H + 0.04, PILLAR_Z], [0.4, 0.24, 0.024], o.code.slot, nd))
    parts.push(...stencil('codeGlyph', o.code.label, [cx, DOOR_H + HEAD_H + 0.08, PILLAR_Z - 0.014], 0.16, o.code.glyph))
  }
  return parts
}

/** The slab leaf: smoked glass, dark top and bottom rails, a light strip on the meeting edge. Boxes only (the live view slides boxes). */
function slabLeaf(dress: DoorDress, o: LeafOpts): Part[] {
  const s = o.side < 0 ? 'L' : 'R'
  const w = o.half + o.tuck
  const cx = (o.side * w) / 2
  const face = -LEAF_T / 2
  return [
    box(`leaf${s}`, [cx, 0, 0], [w, DOOR_H, LEAF_T], o.locked ? 'tmpl.smoke.alarm' : 'tmpl.smoke', glass(o.locked ? 0.85 : SLAB_SMOKE_OPACITY)),
    box(`railLow${s}`, [cx, 0, 0], [w, 0.1, LEAF_T + 0.01], 'tmpl.recess', nd),
    box(`railTop${s}`, [cx, DOOR_H - 0.08, 0], [w, 0.08, LEAF_T + 0.01], 'tmpl.recess', nd),
    box(`edge${s}`, [o.side * 0.03, 0.1, face - 0.006], [0.03, DOOR_H - 0.18, 0.01], o.locked ? 'tmpl.glow.red' : SLAB_LIGHT[dress], glow),
  ]
}

export interface FrameOpts {
  /** The opening, m (2.5, the main gate 4). */
  width: number
  /** The section plate (station dress only; null = none). */
  code: SectionCode | null
  /** Red line and fire threshold edge (locked or fire). */
  alarm: boolean
  /** The alarm bar beside the access panel. */
  locked: boolean
  /** Wall stub each side, m. */
  stub: number
}

/** Where the access panel's status lamp sits (frame-local), and its size: the part the live door recolours. */
export function doorLamp(dress: DoorDress, width: number, style: DoorStyle = LIVE_DOOR_STYLE): { at: Vec3; size: Vec3 } | null {
  if (style === 'slab') return { at: [width / 2 + PILLAR_X, 1.1, PILLAR_Z - PILLAR_W / 2 - 0.006], size: [0.06, 0.5, 0.01] }
  if (dress === 'glass') return null
  return { at: [width / 2 + JAMB + 0.22, 1.34, fz - 0.035], size: [0.08, 0.04, 0.01] }
}

/** The status lamp as a part: red when no entry, green when ready. */
export function lampPart(dress: DoorDress, width: number, red: boolean, style: DoorStyle = LIVE_DOOR_STYLE): Part[] {
  const l = doorLamp(dress, width, style)
  return l ? [box('panelLamp', l.at, l.size, red ? 'tmpl.glow.red' : 'tmpl.glow.green', glow)] : []
}

/** The parts every dressed frame shares: reveals where the leaves run, the light line in its slot, the access panel, the alarm bar. */
function frameCommon(o: FrameOpts, panelFrame: string): Part[] {
  const half = o.width / 2
  const px = half + JAMB + 0.22
  const parts: Part[] = [
    box('revealL', [-half - 0.03, 0, -0.02], [0.06, DOOR_H, WALL_D], 'tmpl.recess', nd),
    box('revealR', [half + 0.03, 0, -0.02], [0.06, DOOR_H, WALL_D], 'tmpl.recess', nd),
    box('revealTop', [0, DOOR_H - 0.06, -0.02], [o.width + 0.12, 0.06, WALL_D], 'tmpl.recess', nd),
    // the light line over the opening (style guide §5): cyan = passage, red = alarm
    box('glowLine', [0, DOOR_H + 0.16, fz - 0.09], [o.width * 0.8, 0.05, 0.02], o.alarm ? 'tmpl.glow.red' : 'tmpl.glow.cyan', glow),
    box('glowSlot', [0, DOOR_H + 0.13, fz - 0.085], [o.width * 0.8 + 0.06, 0.11, 0.012], 'tmpl.recess', nd),
    // the access panel beside the right jamb: a framed dark plate and the reader slot (the lamp is `lampPart`)
    box('panelFrame', [px, 1.05, fz - 0.012], [0.2, 0.42, 0.024], panelFrame, nd),
    box('panelFace', [px, 1.08, fz - 0.026], [0.15, 0.36, 0.01], 'tmpl.recess', nd),
    box('panelSlot', [px, 1.15, fz - 0.034], [0.09, 0.012, 0.008], 'tmpl.metal', nd),
  ]
  if (o.locked) parts.push(box('alarmBar', [half + JAMB + 0.45, 1.0, fz - 0.015], [0.08, 0.9, 0.03], 'tmpl.glow.red', glow), box('alarmSlot', [half + JAMB + 0.45, 0.97, fz - 0.008], [0.14, 0.96, 0.016], 'tmpl.recess', nd))
  return parts
}

/** The station template's frame: panel-white stubs and jambs, a lintel with cut inner corners, the threshold, the section plate. */
function stationFrame(o: FrameOpts): Part[] {
  const half = o.width / 2
  const sx = half + JAMB + o.stub / 2
  const parts: Part[] = [
    box('wallL', [-sx, 0, 0], [o.stub, DOOR_H + 0.6, WALL_D], 'tmpl.panel'),
    box('wallR', [sx, 0, 0], [o.stub, DOOR_H + 0.6, WALL_D], 'tmpl.panel'),
    box('kickL', [-sx, 0, fz - 0.01], [o.stub, 0.14, 0.02], 'tmpl.recess', nd),
    box('kickR', [sx, 0, fz - 0.01], [o.stub, 0.14, 0.02], 'tmpl.recess', nd),
    shell('jambL', [-(half + JAMB / 2), 0, -0.04], [JAMB, DOOR_H + 0.6, WALL_D + 0.08], 0.06, 'tmpl.panel'),
    shell('jambR', [half + JAMB / 2, 0, -0.04], [JAMB, DOOR_H + 0.6, WALL_D + 0.08], 0.06, 'tmpl.panel'),
    box('lintel', [0, DOOR_H, -0.04], [o.width, 0.6, WALL_D + 0.08], 'tmpl.panel'),
    // the opening's cut upper corners (the door reads as a cut-cornered hole, not a rectangle)
    ext('filletL', [[-0.5, 0], [-0.5, 1], [0.5, 1]], [-half + 0.11, DOOR_H - 0.28, -0.04], [0.22, 0.22, WALL_D + 0.08], 'tmpl.panel', nd),
    ext('filletR', [[0.5, 0], [0.5, 1], [-0.5, 1]], [half - 0.11, DOOR_H - 0.28, -0.04], [0.22, 0.22, WALL_D + 0.08], 'tmpl.panel', nd),
    // threshold: a dark plate with caution edge (fire edge in alarm)
    box('threshold', [0, 0, -0.55], [o.width + 0.2, 0.012, 0.6], 'tmpl.recess', nd),
    box('thresholdEdge', [0, 0, -0.86], [o.width + 0.2, 0.014, 0.05], o.alarm ? 'tmpl.code.fire' : 'tmpl.code.caution', nd),
    ...frameCommon(o, 'tmpl.code.caution'),
  ]
  if (o.code) {
    // the section plate at eye height on the left stub (Q21, Q85)
    parts.push(box('codePlate', [-sx, 1.55, fz - 0.012], [Math.min(0.5, o.stub - 0.08), 0.4, 0.024], o.code.slot, nd))
    parts.push(...stencil('codeGlyph', o.code.label, [-sx, 1.62, fz - 0.024], 0.26, o.code.glyph))
  }
  return parts
}

/**
 * The 1920s frame: a pale stone surround on a dark marble skirting with a brass line, fluted dark-marble pilasters on
 * stone plinths, a dark marble lintel with a brass edge under a two-step crown (brass on each step), stepped upper
 * corners, a stone threshold with a brass edge. Brass only as lines (§2b). Crown top 3.9 m, under the pavilion's 4 m roof.
 */
function decoFrame(o: FrameOpts): Part[] {
  const half = o.width / 2
  const sx = half + JAMB + o.stub / 2
  const jx = half + JAMB / 2
  const parts: Part[] = [
    box('wallL', [-sx, 0, 0], [o.stub, DOOR_H + 0.6, WALL_D], 'tmpl.deco.stone'),
    box('wallR', [sx, 0, 0], [o.stub, DOOR_H + 0.6, WALL_D], 'tmpl.deco.stone'),
    box('skirtL', [-sx, 0, fz - 0.015], [o.stub, 0.32, 0.03], 'tmpl.deco.marbleDark', nd),
    box('skirtR', [sx, 0, fz - 0.015], [o.stub, 0.32, 0.03], 'tmpl.deco.marbleDark', nd),
    box('skirtLineL', [-sx, 0.32, fz - 0.025], [o.stub, 0.02, 0.02], 'tmpl.deco.brass', nd),
    box('skirtLineR', [sx, 0.32, fz - 0.025], [o.stub, 0.02, 0.02], 'tmpl.deco.brass', nd),
    shell('jambL', [-jx, 0, -0.04], [JAMB, DOOR_H + 0.6, WALL_D + 0.08], 0.06, 'tmpl.deco.marbleDark'),
    shell('jambR', [jx, 0, -0.04], [JAMB, DOOR_H + 0.6, WALL_D + 0.08], 0.06, 'tmpl.deco.marbleDark'),
    box('plinthL', [-jx, 0, -0.05], [JAMB + 0.06, 0.42, WALL_D + 0.14], 'tmpl.deco.stone'),
    box('plinthR', [jx, 0, -0.05], [JAMB + 0.06, 0.42, WALL_D + 0.14], 'tmpl.deco.stone'),
    box('lintel', [0, DOOR_H, -0.04], [o.width, 0.6, WALL_D + 0.08], 'tmpl.deco.marbleDark'),
    box('lintelLine', [0, DOOR_H + 0.42, -0.04 - (WALL_D + 0.08) / 2 - 0.01], [o.width + 2 * JAMB, 0.025, 0.02], 'tmpl.deco.brass', nd),
    // the stepped crown over the lintel, brass on each step's top edge
    box('crown0', [0, DOOR_H + 0.6, -0.02], [o.width * 0.62, 0.15, WALL_D], 'tmpl.deco.marbleDark'),
    box('crown1', [0, DOOR_H + 0.75, -0.02], [o.width * 0.3, 0.15, WALL_D], 'tmpl.deco.marbleDark'),
    box('crownEdge0', [0, DOOR_H + 0.725, -0.02 - WALL_D / 2 - 0.01], [o.width * 0.62 + 0.02, 0.025, 0.02], 'tmpl.deco.brass', nd),
    box('crownEdge1', [0, DOOR_H + 0.875, -0.02 - WALL_D / 2 - 0.01], [o.width * 0.3 + 0.02, 0.025, 0.02], 'tmpl.deco.brass', nd),
    // stepped upper corners of the opening (§3: stepped, not a plain rectangle)
    box('stepL0', [-half + 0.12, DOOR_H - 0.12, -0.04], [0.24, 0.12, WALL_D + 0.08], 'tmpl.deco.marbleDark', nd),
    box('stepL1', [-half + 0.06, DOOR_H - 0.24, -0.04], [0.12, 0.12, WALL_D + 0.08], 'tmpl.deco.marbleDark', nd),
    box('stepR0', [half - 0.12, DOOR_H - 0.12, -0.04], [0.24, 0.12, WALL_D + 0.08], 'tmpl.deco.marbleDark', nd),
    box('stepR1', [half - 0.06, DOOR_H - 0.24, -0.04], [0.12, 0.12, WALL_D + 0.08], 'tmpl.deco.marbleDark', nd),
    // threshold: a stone step with a brass edge (fire edge in alarm)
    box('threshold', [0, 0, -0.55], [o.width + 0.2, 0.012, 0.6], 'tmpl.deco.stone', nd),
    box('thresholdEdge', [0, 0, -0.86], [o.width + 0.2, 0.014, 0.05], o.alarm ? 'tmpl.code.fire' : 'tmpl.deco.brass', nd),
    ...frameCommon(o, 'tmpl.deco.marbleDark'),
  ]
  // the pilasters' fluting: three brass lines on each front face
  for (const s of [-1, 1] as const) for (let k = -1; k <= 1; k++) parts.push(box(`flute${s < 0 ? 'L' : 'R'}${k + 1}`, [s * jx + k * 0.08, 0.5, -0.04 - (WALL_D + 0.08) / 2 - 0.006], [0.02, DOOR_H - 0.3, 0.012], 'tmpl.deco.brass', nd))
  return parts
}

/** The glass door's frame: today's slim header (`station/doorMesh.ts` before the roll-out). */
function glassFrame(o: FrameOpts): Part[] {
  return [box('header', [0, DOOR_H, 0], [o.width + 0.3, 0.12, LEAF_T * 2], 'door.header')]
}

export function doorFrame(dress: DoorDress, o: FrameOpts, style: DoorStyle = LIVE_DOOR_STYLE): Part[] {
  if (style === 'slab') return slabFrame(dress, o)
  return dress === 'station' ? stationFrame(o) : dress === 'deco' ? decoFrame(o) : glassFrame(o)
}

export interface LeafOpts {
  /** −1 = the leaf on −x, 1 = on +x. */
  side: -1 | 1
  /** Half the opening, m. */
  half: number
  /** The leaf runs this far into the wall past the opening, m (live: `SlidingDoors.LEAF_TUCK`; gallery 0). */
  tuck: number
  fire: boolean
  /** The section's foot band (station dress). */
  code: SectionCode | null
  /** Locked glass leaves are dark red (glass dress). */
  locked: boolean
}

/**
 * One leaf, shut, in door coordinates: its meeting edge at x = 0, its body out to `side · (half + tuck)`. The first part
 * is the body. Every part of a shut, non-fire leaf is a box (the live door slides and clips them as boxes).
 */
export function doorLeaf(dress: DoorDress, o: LeafOpts, style: DoorStyle = LIVE_DOOR_STYLE): Part[] {
  const { side, half } = o
  const s = side < 0 ? 'L' : 'R'
  const w = half + o.tuck
  const cx = (side * w) / 2
  const face = -LEAF_T / 2
  // a part spanning u0..u1 out from the meeting edge
  const at = (u0: number, u1: number, y: number, z: number): Vec3 => [(side * (u0 + u1)) / 2, y, z]
  if (style === 'period' && dress === 'glass') return [box(`leaf${s}`, [cx, 0, 0], [w, DOOR_H, LEAF_T], o.locked ? 'door.locked' : 'door.leaf', o.locked ? { opacity: 0.85 } : { opacity: 0.6 })]
  if (o.fire) {
    // the fire leaf is the same in both dresses: the safety code keeps its meaning (§1)
    const fx = (side * half) / 2
    return [
      box(`leaf${s}`, [cx, 0, 0], [w, DOOR_H, LEAF_T], 'tmpl.code.fire'),
      box(`seam${s}`, [side * 0.015, 0, face - 0.004], [0.03, DOOR_H, 0.008], 'tmpl.recess', nd),
      ...hazardBand(`haz${s}Top`, [fx, DOOR_H - 0.42, face], half - 0.12, 0.26, 'tmpl.code.caution'),
      ...hazardBand(`haz${s}Low`, [fx, 0.16, face], half - 0.12, 0.26, 'tmpl.code.caution'),
      // the left leaf (−x) is on the reader's right: DOOR there, FIRE on the other
      ...stencil(`fire${s}`, side < 0 ? 'DOOR' : 'FIRE', [fx, DOOR_H - 0.85, face], 0.24, 'tmpl.code.glyphLight'),
      box(`port${s}`, [fx, 1.55, face - 0.004], [0.22, 0.32, 0.008], 'tmpl.recess', nd),
    ]
  }
  if (style === 'slab') return slabLeaf(dress, o)
  if (dress === 'station') {
    const wu = half / 2 - 0.12 // the window, off-centre towards the meeting edge (template)
    const parts: Part[] = [
      box(`leaf${s}`, [cx, 0, 0], [w, DOOR_H, LEAF_T], 'tmpl.panelB'),
      box(`seam${s}`, [side * 0.015, 0, face - 0.004], [0.03, DOOR_H, 0.008], 'tmpl.recess', nd),
      box(`window${s}Reveal`, at(wu - 0.21, wu + 0.21, 1.3, face - 0.004), [0.42, 1.15, 0.008], 'tmpl.recess', nd),
      box(`window${s}`, at(wu - 0.16, wu + 0.16, 1.36, face - 0.012), [0.32, 1.03, 0.008], 'tmpl.glass', glass(0.55)),
    ]
    if (o.code) parts.push(box(`foot${s}`, at(0.05, half - 0.05, 0.12, face - 0.004), [half - 0.1, 0.36, 0.008], o.code.slot, nd))
    return parts
  }
  // deco: green marble, a brass inlay frame, a stepped window in a dark reveal, a dark kick band with a brass line
  const i0 = 0.12
  const i1 = half - 0.14
  const wl = Math.min(0.65, half - 0.6) // the window's lower block, centred in the inlay frame
  const wm = (i0 + i1) / 2
  return [
    box(`leaf${s}`, [cx, 0, 0], [w, DOOR_H, LEAF_T], 'tmpl.deco.marble'),
    box(`seam${s}`, [side * 0.015, 0, face - 0.004], [0.03, DOOR_H, 0.008], 'tmpl.deco.marbleDark', nd),
    box(`kick${s}`, at(0.03, half - 0.02, 0, face - 0.005), [half - 0.05, 0.3, 0.01], 'tmpl.deco.marbleDark', nd),
    box(`kickLine${s}`, at(0.03, half - 0.02, 0.3, face - 0.008), [half - 0.05, 0.02, 0.016], 'tmpl.deco.brass', nd),
    box(`inlayA${s}`, at(i0 - 0.0125, i0 + 0.0125, 0.42, face - 0.004), [0.025, DOOR_H - 0.72, 0.008], 'tmpl.deco.brass', nd),
    box(`inlayB${s}`, at(i1 - 0.0125, i1 + 0.0125, 0.42, face - 0.004), [0.025, DOOR_H - 0.72, 0.008], 'tmpl.deco.brass', nd),
    box(`inlayLow${s}`, at(i0, i1, 0.42, face - 0.004), [i1 - i0, 0.025, 0.008], 'tmpl.deco.brass', nd),
    box(`inlayTop${s}`, at(i0, i1, DOOR_H - 0.325, face - 0.004), [i1 - i0, 0.025, 0.008], 'tmpl.deco.brass', nd),
    box(`window${s}Reveal`, at(wm - wl / 2 - 0.05, wm + wl / 2 + 0.05, 1.05, face - 0.004), [wl + 0.1, 1.25, 0.008], 'tmpl.deco.marbleDark', nd),
    box(`window${s}StepReveal`, at(wm - wl / 4 - 0.05, wm + wl / 4 + 0.05, 2.3, face - 0.004), [wl / 2 + 0.1, 0.35, 0.008], 'tmpl.deco.marbleDark', nd),
    box(`window${s}`, at(wm - wl / 2, wm + wl / 2, 1.1, face - 0.012), [wl, 1.15, 0.008], 'tmpl.glass', glass(0.55)),
    box(`window${s}Step`, at(wm - wl / 4, wm + wl / 4, 2.25, face - 0.012), [wl / 2, 0.35, 0.008], 'tmpl.glass', glass(0.55)),
  ]
}

/**
 * A box part's span out from the meeting edge after the leaf slid `slide` m into the wall, clipped to the part of the
 * leaf still showing (out to `limit` from the door's centre): [from, to] along the leaf, or null when hidden.
 */
export function clipLeafPart(part: Part, side: -1 | 1, slide: number, limit: number): [number, number] | null {
  const u = side * part.at[0]
  const lo = u - part.size[0] / 2 + slide
  const hi = Math.min(u + part.size[0] / 2 + slide, limit)
  return hi - lo > 1e-4 ? [lo, hi] : null
}

/** A gallery door: frame, lamp and both leaves in `state` (open = parked, 0.12 m showing at each reveal). */
function galleryDoor(dress: DoorDress, state: DoorState, code: SectionCode | null, style: DoorStyle): Part[] {
  const fire = state === 'fire'
  const locked = state === 'locked'
  const half = DOOR_W / 2
  const parts = [...doorFrame(dress, { width: DOOR_W, code, alarm: fire || locked, locked, stub: GALLERY_STUB }, style), ...lampPart(dress, DOOR_W, fire || locked, style)]
  const showing = 0.12
  for (const side of [-1, 1] as const) {
    const leaf = doorLeaf(dress, { side, half, tuck: 0, fire, code, locked }, style)
    if (state !== 'open') {
      parts.push(...leaf)
      continue
    }
    for (const p of leaf) {
      const span = clipLeafPart(p, side, half - showing, half)
      if (span) parts.push({ ...p, at: [(side * (span[0] + span[1])) / 2, p.at[1], p.at[2]], size: [span[1] - span[0], p.size[1], p.size[2]] })
    }
  }
  return parts
}

/** The station template door in its states, at the station's door size (2.5 m gap, 3 m leaves): the period look, before Q130. */
export function door(state: DoorState, code: SectionCode = CODES.store): EntityDef {
  return { def: `tmpl.door.${state}`, parts: galleryDoor('station', state, code, 'period'), ...BASE }
}

/** The 1920s door in its states: the territory's dress on the same slider (Q89): the period look, before Q130. */
export function decoDoor(state: DoorState): EntityDef {
  return { def: `tmpl.deco.door.${state}`, parts: galleryDoor('deco', state, null, 'period'), ...BASE }
}

/** The slab door (Q130, live on every station door) in its states and dresses; the station dress carries its section. */
export function slabDoor(state: DoorState, dress: DoorDress, code: SectionCode | null = dress === 'station' ? CODES.store : null): EntityDef {
  return { def: `tmpl.slab.door.${dress}.${state}`, parts: galleryDoor(dress, state, code, 'slab'), ...BASE }
}

/** Today's door (`station/doorMesh.ts` before the roll-out) as a def, for the gallery's like-for-like comparison. */
export function doorToday(): EntityDef {
  return {
    def: 'tmpl.door.today',
    parts: [
      box('leafL', [-DOOR_W / 4, 0, 0], [DOOR_W / 2, DOOR_H, LEAF_T], 'door.leaf', glass(0.6)),
      box('leafR', [DOOR_W / 4, 0, 0], [DOOR_W / 2, DOOR_H, LEAF_T], 'door.leaf', glass(0.6)),
      box('header', [0, DOOR_H, 0], [DOOR_W + 0.3, 0.12, LEAF_T * 2], 'door.header'),
    ],
    ...BASE,
    note: "[measured baseline] today's sliding door, station/doorMesh.ts, as a def",
  }
}

/** A live door's static frame as a batched def (no collider: the wall gap and its colliders are the layout's). */
export function frameDef(id: string, dress: DoorDress, o: Omit<FrameOpts, 'stub'>): EntityDef {
  return { def: id, parts: doorFrame(dress, { ...o, stub: LIVE_STUB }), collider: { mode: 'none' }, instancing: 'batch', note: '[proposal] door roll-out 2026-12-05 (Q84, Q89)' }
}
