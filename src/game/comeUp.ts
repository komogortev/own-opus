/**
 * "[The Doctor comes up to the stage.]" (playtest B5, 2026-12-04): she walks to a mark beside him before the question
 * is asked. Scripted, not routed: the NPC grid does not reach the stage and its 0.8 m edge is above a walker's step.
 * The mark follows him while she walks, so she ends beside him wherever he has gone.
 */
import type { NpcPawn } from '@/station/npc/NpcPawn'
import { STAGE_PLINTH, STAGE_Y } from '@/station/venueDressings'

export type Spot = { x: number; y: number; z: number }

/** She stands this far from him, m. */
export const BESIDE_M = 1.2
/** Her pace, m/s, and the longest the question waits for her, s `[proposal]`. */
export const DOCTOR_PACE = 1.6
export const DOCTOR_WALK_CAP_S = 6
/** The stage's south (front) edge and the box she may stand in on it (`venueDressings.concert`). */
const EDGE_Z = 13
const STAGE = { x0: -5.4, x1: 9.4, z0: EDGE_Z + 0.3, z1: 18.7 }
/** Solid things on the stage: the plinth and the two speaker stacks, half widths with her own, m. */
const SOLIDS = [
  { x: STAGE_PLINTH.x, z: STAGE_PLINTH.z, h: 0.75 },
  { x: -5.2, z: 13.8, h: 0.9 },
  { x: 9.2, z: 13.8, h: 0.9 },
]

/** A free spot beside him: to either side first (the side away from the plinth), then behind or in front. */
export function markBeside(him: Spot): Spot {
  const side = him.x >= STAGE_PLINTH.x ? 1 : -1
  const onStage = him.y > STAGE_Y - 0.4
  const tries = [[side, 0], [-side, 0], [0, 1], [0, -1]].map(([dx, dz]) => ({ x: him.x + dx! * BESIDE_M, y: him.y, z: him.z + dz! * BESIDE_M }))
  const free = (p: Spot) =>
    !onStage || (p.x >= STAGE.x0 && p.x <= STAGE.x1 && p.z >= STAGE.z0 && p.z <= STAGE.z1 && !SOLIDS.some((s) => Math.abs(p.x - s.x) < s.h && Math.abs(p.z - s.z) < s.h))
  return tries.find(free) ?? tries[0]!
}

/** From `from` to `to`; a climb onto the stage goes up at its front edge. `f` = 0..1 of the way. */
export function alongWay(from: Spot, to: Spot, f: number): Spot {
  const climbs = to.y - from.y > 0.4
  const way = climbs ? [from, { x: to.x, y: from.y, z: EDGE_Z - 0.4 }, { x: to.x, y: to.y, z: EDGE_Z + 0.3 }, to] : [from, to]
  const legs = way.slice(1).map((p, i) => Math.hypot(p.x - way[i]!.x, p.y - way[i]!.y, p.z - way[i]!.z))
  let left = Math.min(1, Math.max(0, f)) * legs.reduce((a, b) => a + b, 0)
  for (let i = 0; i < legs.length; i++) {
    const len = legs[i]!
    if (left <= len || i === legs.length - 1) {
      const k = len > 0 ? Math.min(1, left / len) : 1
      const a = way[i]!, b = way[i + 1]!
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k }
    }
    left -= len
  }
  return to
}

export class ComeUp {
  private t = 0
  private readonly from: Spot
  private readonly dur: number

  constructor(private readonly body: NpcPawn, private readonly him: () => Spot) {
    const [x, y, z] = body.feet
    this.from = { x, y, z }
    const m = markBeside(him())
    this.dur = Math.min(DOCTOR_WALK_CAP_S, (Math.hypot(m.x - x, m.z - z) + 0.6) / DOCTOR_PACE)
    body.seated = false
  }

  /** One fixed step; true once she is there (facing him). */
  step(dt: number): boolean {
    this.t += dt
    const him = this.him()
    const done = this.t >= this.dur
    const p = alongWay(this.from, markBeside(him), done ? 1 : this.t / this.dur)
    const [x, , z] = this.body.feet
    const w = this.body.walker
    const moved = Math.hypot(p.x - x, p.z - z)
    w.placeAt(p, done || moved < 1e-4 ? undefined : { x: (p.x - x) / moved, y: 0, z: (p.z - z) / moved })
    if (done) this.body.face(him.x, him.z)
    else w.velocity.set((p.x - x) / dt, 0, (p.z - z) / dt) // the drawing's walk pose reads these
    w.distanceWalked += moved
    return done
  }
}
