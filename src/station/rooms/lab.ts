/**
 * The lab (room-ne-a) at the base grade (scene detail grade slice 1, plan `docs/plans/scene-detail-grade.md` §3, §7).
 *
 * - **Skins**: the Opening's bed bay keeps its boxes (`venueDressings.lab()`: positions, colliders, nav blocks and the
 *   tests that walk the historian out of the bay are unchanged); at the base grade the venue stops drawing them and
 *   these defs are drawn over them, world-axis aligned like the boxes.
 * - **Base**: the medical suite's working zones, placed by the solver round the bay: the Doctor's desk on the inner
 *   wall right of the door (computer, her morning mug, papers, lamp, tower, chair), the counter with the sink on the
 *   outer wall toward the apparatus room, the supply shelf on the outer wall toward the infirmary, the instrument
 *   trolley and its stool left of the door by the exam couch, a bin by the desk. Both inner doors sit mid-wall
 *   (apparatus at u −4.9, infirmary at u +3.7), so the zones fill the arcs between them and the street door.
 * - The body-apparatus room (`app`) is reserved for the freezer (owner, plan §8 Q3): nothing is placed there.
 *
 * Every position is `[proposal]`.
 */
import type { Placement } from '@/entities'
import { deckFloorY } from '../sectorLayout'
import { LAB_LAYOUT, LAB_START } from '../venueDressings'
import { PAVILIONS, toLocal } from '../pavilions'
import type { RoomSpec } from './types'

const LAB = PAVILIONS.find((p) => p.id === 'lab')!
const Y2 = deckFloorY(LAB.deck)

/** The skins over the bay's boxes: world positions, yaw 0 (the boxes are world-axis aligned). */
export const LAB_SKINS: readonly Placement[] = [
  { id: 'room:lab:skin-bed', def: 'med.bed', at: [LAB_LAYOUT.bed.x, Y2, LAB_LAYOUT.bed.z] },
  { id: 'room:lab:skin-monitor', def: 'med.monitor-stand', at: [LAB_LAYOUT.monitor.x, Y2, LAB_LAYOUT.monitor.z], yaw: Math.PI },
  { id: 'room:lab:skin-iv', def: 'med.iv-pole', at: [LAB_LAYOUT.ivPole.x, Y2, LAB_LAYOUT.ivPole.z] },
  { id: 'room:lab:skin-cabinet', def: 'med.cabinet', at: [LAB_LAYOUT.cabinet.x, Y2, LAB_LAYOUT.cabinet.z] },
  { id: 'room:lab:skin-exam', def: 'med.exam-table', at: [LAB_LAYOUT.examTable.x, Y2, LAB_LAYOUT.examTable.z] },
  { id: 'room:lab:skin-curtain', def: 'med.curtain', at: [LAB_LAYOUT.curtain.x, Y2, LAB_LAYOUT.curtain.z] },
]

/** His start at the bed's foot, as a fraction of the room (the Opening's first frame stands there). */
const start = (() => {
  const [u, v] = toLocal(LAB, LAB_START.x, LAB_START.z)
  return { u: u / LAB.rx, v: v / LAB.rz }
})()
const bed = (() => {
  const [u, v] = toLocal(LAB, LAB_LAYOUT.bed.x, LAB_LAYOUT.bed.z)
  return { u: u / LAB.rx, v: v / LAB.rz }
})()

export const LAB_SPEC: RoomSpec = {
  archetype: 'medical',
  story: [
    { key: 'his-start', u: start.u, v: start.v, r: 1.2 },
    // The staff stand round the bed for the Opening; keep the bed's ring clear.
    { key: 'bedside', u: bed.u, v: bed.v, r: 2.2 },
  ],
  items: [
    // The Doctor's desk zone: on the inner wall right of the street door.
    { key: 'desk', def: 'med.desk', at: 'wall', t: -0.075 },
    { key: 'chair', def: 'med.chair', at: 'by', parent: 'desk', out: 0.28, dx: -0.15 },
    { key: 'computer', def: 'med.computer', at: 'on', parent: 'desk', anchor: 'top', dx: -0.15, dz: 0.08 },
    { key: 'mug', def: 'med.mug', at: 'on', parent: 'desk', anchor: 'top', dx: 0.38, dz: -0.18, yaw: 0.6 },
    { key: 'papers', def: 'med.papers', at: 'on', parent: 'desk', anchor: 'top', dx: 0.42, dz: 0.08, yaw: -0.2 },
    { key: 'lamp', def: 'med.desk-lamp', at: 'on', parent: 'desk', anchor: 'top', dx: -0.58, dz: 0.2, yaw: 0.3 },
    { key: 'tower', def: 'med.tower', at: 'on', parent: 'desk', anchor: 'base', dx: -0.45, dz: 0.05 },
    { key: 'bin', def: 'med.bin', at: 'by', parent: 'desk', out: 0.05, dx: -1.0, turn: 0 },
    // The wash counter on the outer wall at the apparatus end; gloves and the sharps bin on it.
    { key: 'counter', def: 'med.counter', at: 'wall', t: 0.42 },
    { key: 'gloves', def: 'med.gloves', at: 'on', parent: 'counter', anchor: 'top', dx: 0.2, dz: 0.1 },
    { key: 'sharps', def: 'med.sharps', at: 'on', parent: 'counter', anchor: 'top', dx: 0.5, dz: 0.12 },
    { key: 'bottle-1', def: 'med.bottle', at: 'on', parent: 'counter', anchor: 'top', dx: -0.05, dz: 0.15 },
    // The supply shelf on the outer wall at the infirmary end.
    { key: 'shelf', def: 'med.shelf', at: 'wall', t: -0.37 },
    // The instrument trolley and a stool, free on the floor left of the street door, beside the exam couch.
    { key: 'trolley', def: 'med.trolley', at: 'floor', u: -0.36, v: 0.66, yaw: Math.PI },
    { key: 'dish', def: 'med.dish', at: 'on', parent: 'trolley', anchor: 'top', dx: -0.15, dz: -0.05 },
    { key: 'instruments', def: 'med.instruments', at: 'on', parent: 'trolley', anchor: 'top', dx: 0.12, dz: -0.04 },
    { key: 'bottle-2', def: 'med.bottle.amber', at: 'on', parent: 'trolley', anchor: 'top', dx: 0.26, dz: 0.12 },
    { key: 'bottle-3', def: 'med.bottle', at: 'on', parent: 'trolley', anchor: 'top', dx: 0.18, dz: 0.14 },
    { key: 'stool', def: 'med.stool', at: 'by', parent: 'trolley', out: 0.55, turn: 0 },
  ],
}
