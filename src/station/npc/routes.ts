/**
 * Routes over the portal graph (`venues.ts` SECTOR_PORTALS): which volumes a pawn crosses to reach a
 * target, and the waypoints of every deck change on the way (the lift, the stairs). Same-deck portals
 * (the main door, the open floor, street doors) need no leg: the nav grid walks through them when both
 * sides are allowed volumes.
 *
 * A pawn's ACCESS is the set of volumes it may stand in; the planner never leaves it, neither on the
 * portal graph nor on the grid. `PUBLIC_ROUTE` is the visitors' set (EPISODES-ARCHITECTURE §3c: spawn
 * room → lift → lobby → main gate → base floor → stairs → balcony; never a room or the top floor).
 */
import { CONNECTIONS, deckFloorY } from '../sectorLayout'
import { LIFT_FRONT } from '../Lift'
import { SECTOR_PORTALS, SECTOR_VOLUMES, type Portal } from '../venues'
import type { NavGrid } from './navGrid'

export type Vec3 = [number, number, number]

export type RouteStep =
  | { kind: 'go'; p: Vec3; label: string }
  /** Board at `from` deck (wait for open doors, walk to a car slot), ride, step out at `to`. */
  | { kind: 'lift'; from: number; to: number }

/** Visitors: the public's side and the shared floors the public route crosses. */
export const PUBLIC_ROUTE: readonly string[] = ['spawn-room', 'lobby', 'common-floor', 'atrium-hall', 'street-d2']

/** A deck-changing portal: waypoints from its `a` side to its `b` side (reversed for b → a). */
export interface PortalLeg {
  via: string
  a: string
  b: string
  aDeck: number
  bDeck: number
  /** Feet waypoints a → b (first = approach on a's deck, last = exit on b's deck). Empty for the lift. */
  path: Vec3[]
  /**
   * Waypoints b → a when they differ from `path` reversed: the public flights' down lane (interior round 2, Q162). On a
   * wide flight the up and down streams of a shift change met head-on and pushed a body against the balustrade, stuck.
   */
  pathDown?: Vec3[]
  lift?: boolean
}

/** A public flight's lane offset from its centre line, m (two lanes on the 4 m flight, Q162). */
export const STAIR_LANE = 0.8

const stairLeg = (p: Portal): PortalLeg | null => {
  const c = CONNECTIONS.find((k) => k.id === p.via)
  if (!c) return null
  const cx = (c.x0 + c.x1) / 2
  const y0 = deckFloorY(c.deck)
  // A public flight keeps right both ways: up on its −x half (facing +z, right is −x), down on its +x half.
  const lane = c.flare ? STAIR_LANE : 0
  const leg = (x: number): Vec3[] => [
    [x, y0, c.z0 - 3],
    [x, y0 + 6, c.z1 + 1.2],
  ]
  return {
    via: p.via,
    a: p.a,
    b: p.b,
    aDeck: c.deck,
    bDeck: c.deck + 1,
    path: leg(cx - lane),
    ...(lane ? { pathDown: leg(cx + lane).reverse() } : {}),
  }
}

/** A body caught on a flight by a replan (a shift ends mid-climb): the nearer landing, so it steps off the way the flight
 *  runs instead of being planned across the deck below (the grand flights' balustrades stop that, Q162). */
export function offFlight(feet: Vec3): { p: Vec3; deck: number } | undefined {
  const [x, y, z] = feet
  const c = CONNECTIONS.find((k) => k.kind === 'stairs' && x > k.x0 && x < k.x1 && z > k.z0 && z < k.z1 && y > deckFloorY(k.deck) + 0.3 && y < deckFloorY(k.deck) + 5.7)
  if (!c) return undefined
  const y0 = deckFloorY(c.deck)
  const lx = Math.min(c.x1 - 0.7, Math.max(c.x0 + 0.7, x))
  return y - y0 < 3 ? { p: [lx, y0, c.z0 - 2], deck: c.deck } : { p: [lx, y0 + 6, c.z1 + 1.2], deck: c.deck + 1 }
}

/** Legs for every deck-changing portal of the sector. */
export const PORTAL_LEGS: readonly PortalLeg[] = SECTOR_PORTALS.flatMap((p): PortalLeg[] => {
  if (p.via.startsWith('lift')) return [{ via: p.via, a: p.a, b: p.b, aDeck: 0, bDeck: 1, path: [], lift: true }]
  const s = stairLeg(p)
  return s ? [s] : []
})

const deckOf = (id: string) => SECTOR_VOLUMES.find((v) => v.id === id)?.deck ?? -1

/** Volume sequence from `from` to `to` through `access` (BFS over the portal graph); null when none. */
export function volumePath(from: string, to: string, access: ReadonlySet<string>, portals: readonly Portal[] = SECTOR_PORTALS): string[] | null {
  if (!access.has(from) || !access.has(to)) return null
  const prev = new Map<string, string>([[from, '']])
  const queue = [from]
  while (queue.length) {
    const cur = queue.shift()!
    if (cur === to) break
    for (const p of portals) {
      const next = p.a === cur ? p.b : p.b === cur ? p.a : null
      if (!next || prev.has(next) || !access.has(next)) continue
      prev.set(next, cur)
      queue.push(next)
    }
  }
  if (!prev.has(to)) return null
  const out = [to]
  for (let v = to; v !== from; ) out.push((v = prev.get(v)!))
  return out.reverse()
}

export interface PlanOptions {
  access: ReadonlySet<string>
  /** Legs available (known positive: the lift removed). */
  legs?: readonly PortalLeg[]
  portals?: readonly Portal[]
}

/**
 * Plan from feet `from` (in volume `fromVol`) to feet `to` in volume `toVol`. Returns the steps, or a
 * reason when the target is not reachable within `access`.
 */
export function planRoute(nav: NavGrid, from: Vec3, fromVol: string, to: Vec3, toVol: string, o: PlanOptions): { steps: RouteStep[] } | { unreachable: string } {
  const legs = o.legs ?? PORTAL_LEGS
  const portals = (o.portals ?? SECTOR_PORTALS).filter((p) => deckOf(p.a) === deckOf(p.b) || legs.some((l) => l.via === p.via))
  const vp = volumePath(fromVol, toVol, o.access, portals)
  if (!vp) return { unreachable: `no portal path ${fromVol} → ${toVol} within access` }
  const allowed = nav.mask(o.access)
  const steps: RouteStep[] = []
  let cur: Vec3 = [...from]
  let deck = deckOf(fromVol)
  const walk = (target: Vec3, label: string): boolean => {
    const pts = nav.path(deck, cur[0], cur[2], target[0], target[2], allowed)
    if (!pts) return false
    for (const p of pts) steps.push({ kind: 'go', p: [p.x, deckFloorY(deck), p.z], label })
    cur = [pts[pts.length - 1].x, deckFloorY(deck), pts[pts.length - 1].z]
    return true
  }
  for (let i = 0; i + 1 < vp.length; i++) {
    const a = vp[i]
    const b = vp[i + 1]
    const cands = legs.filter((l) => (l.a === a && l.b === b) || (l.b === a && l.a === b))
    if (cands.length === 0) continue // same-deck portal: the grid walks through it
    // Nearest leg entry from where the body is.
    const entry = (l: PortalLeg): Vec3 => (l.lift ? [LIFT_FRONT.x, deckFloorY(l.a === a ? l.aDeck : l.bDeck), LIFT_FRONT.z] : l.a === a ? l.path[0] : (l.pathDown?.[0] ?? l.path[l.path.length - 1]))
    cands.sort((l, m) => Math.hypot(entry(l)[0] - cur[0], entry(l)[2] - cur[2]) - Math.hypot(entry(m)[0] - cur[0], entry(m)[2] - cur[2]))
    const leg = cands[0]
    const forward = leg.a === a
    if (!walk(entry(leg), `to ${leg.via}`)) return { unreachable: `no floor path on deck ${deck} to ${leg.via}` }
    if (leg.lift) {
      const fromDeck = forward ? leg.aDeck : leg.bDeck
      const toDeck = forward ? leg.bDeck : leg.aDeck
      steps.push({ kind: 'lift', from: fromDeck, to: toDeck })
      deck = toDeck
      cur = [LIFT_FRONT.x, deckFloorY(deck), LIFT_FRONT.z]
    } else {
      const path = forward ? leg.path : (leg.pathDown ?? [...leg.path].reverse())
      for (const p of path.slice(1)) steps.push({ kind: 'go', p: [...p], label: leg.via })
      deck = forward ? leg.bDeck : leg.aDeck
      cur = [...path[path.length - 1]]
    }
  }
  if (!walk(to, `to ${toVol}`)) return { unreachable: `no floor path on deck ${deck} to the target in ${toVol}` }
  return { steps }
}
