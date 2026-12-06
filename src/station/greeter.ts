/**
 * The greeter's desk (owner O73, playthrough 2026-12-05: "a greeter in the hall: a mini desk with a receptionist
 * standing at it; she is the blocker who tells him he cannot leave the station"). A small stand-up desk on the common
 * floor outside the reception's main door, on the west side of the passage (the guard post stands on its east side),
 * with the receptionist behind it facing the passage. Placed from the reception pavilion's door (`doorOf`), never from
 * fixed coordinates, so it follows the reception if the layout moves it. Every offset is `[proposal]`.
 *
 * The desk is built with the station props (`stationProps.ts`): same toon ramp, collider and NPC grid cells closed.
 */
import type { EntityDef, Part, Placement, Vec3 } from '@/entities'
import { PAVILIONS, doorOf } from './pavilions'
import { deckFloorY } from './sectorLayout'

const box = (name: string, at: Vec3, size: Vec3, slot: string): Part => ({ name, prim: { kind: 'box' }, at, size, slot })

/** Out of the reception's main door toward the hall, and to the passage's west side, m. */
export const GREETER_OFFSET = { out: 4.2, side: 4.5 } as const

/** The desk's centre, the receptionist's spot behind it, and the point she faces (the passage). World x, z. */
export function greeterLayout(): { desk: { x: number; z: number; yaw: number }; stand: { x: number; z: number }; face: [number, number] } {
  const rec = PAVILIONS.find((p) => p.id === 'rec')!
  const d = doorOf(rec)!
  const [ox, oz] = d.out
  // West of the passage when the door faces +z: the side vector is the door's out turned a quarter to the left.
  const sx = -oz
  const sz = ox
  const desk = { x: d.x + ox * GREETER_OFFSET.out + sx * GREETER_OFFSET.side, z: d.z + oz * GREETER_OFFSET.out + sz * GREETER_OFFSET.side }
  // The desk's front (local −z) faces back toward the passage (−side); yaw turns local −z onto that direction.
  const yaw = Math.atan2(sx, sz)
  const stand = { x: desk.x + sx * 0.85, z: desk.z + sz * 0.85 }
  return { desk: { ...desk, yaw }, stand, face: [desk.x - sx * 3, desk.z - sz * 3] }
}

export const GREETER = greeterLayout()

/** A small stand-up desk: a counter top, a panelled front, a sign-in book and a lamp. Front = local −z. */
export function greeterDesk(): EntityDef {
  return {
    def: 'prop.greeter-desk',
    parts: [
      box('plinth', [0, 0, 0], [1.3, 0.08, 0.6], 'prop.post.frame'),
      box('body', [0, 0.08, 0.02], [1.24, 0.9, 0.52], 'prop.post.body'),
      box('front', [0, 0.16, -0.25], [1.1, 0.7, 0.03], 'prop.post.counter'),
      box('top', [0, 0.98, 0], [1.4, 0.05, 0.66], 'prop.post.counter'),
      box('book', [-0.25, 1.03, -0.05], [0.34, 0.025, 0.24], 'prop.med.paper'),
      box('lamp-foot', [0.45, 1.03, 0.15], [0.1, 0.03, 0.1], 'prop.post.frame'),
      box('lamp', [0.45, 1.06, 0.15], [0.05, 0.3, 0.05], 'prop.post.lamp'),
    ],
    collider: { mode: 'bounds' },
    instancing: 'batch',
    note: '[proposal] O73 greeter desk',
  }
}

export const GREETER_DESK_PLACEMENT: Placement = { id: 'prop:greeter-desk', def: 'prop.greeter-desk', at: [GREETER.desk.x, deckFloorY(1), GREETER.desk.z], yaw: GREETER.desk.yaw }
