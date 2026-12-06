/**
 * Room reachability on the crowd's grid (plan §4): with a dressing's cells closed, every open cell of a room must
 * still connect to the cell inside its street door (or, for a satellite, the inner door into its host). The 1 m
 * cells make this the binding rule: a 0.8 m gap between a desk and a bed is a closed cell.
 * Three-free; reads `NavGrid.decks` only.
 */
import type { NavGrid } from '../npc/navGrid'
import { CELL } from '../npc/navGrid'
import { PAVILIONS, doorOf, inRoom, innerDoor, innerDoorOf, overlapping, ownsShared, type Pavilion } from '../pavilions'

export interface RoomReach {
  /** Open cells of the room on the grid. */
  open: number
  /** Of those, the ones not connected to the door cell. */
  cutOff: number
  /** False when the door's own cell is closed. */
  doorOpen: boolean
}

/** The point just inside the room's entrance: 0.8 m in from the street door, or from the inner door into its host. */
export function entranceOf(p: Pavilion, all: readonly Pavilion[] = PAVILIONS): [number, number] {
  const d = doorOf(p)
  if (d) {
    const L = Math.hypot(...d.out)
    return [d.x - (d.out[0] / L) * 0.8, d.z - (d.out[1] / L) * 0.8]
  }
  const host = overlapping(p, all).find((q) => innerDoor(p.id, q.id))
  if (!host) throw new Error(`room ${p.id}: no door`)
  const owner = ownsShared(p, host) ? p : host
  const dp = innerDoorOf(owner, owner === p ? host : p)
  const L = Math.hypot(p.x - dp.x, p.z - dp.z)
  return [dp.x + ((p.x - dp.x) / L) * 0.8, dp.z + ((p.z - dp.z) / L) * 0.8]
}

export function roomReach(nav: Pick<NavGrid, 'decks'>, p: Pavilion, all: readonly Pavilion[] = PAVILIONS): RoomReach {
  const g = nav.decks[p.deck]
  const cellOf = (x: number, z: number) => {
    const i = Math.floor((x - g.x0) / CELL)
    const k = Math.floor((z - g.z0) / CELL)
    return i < 0 || k < 0 || i >= g.nx || k >= g.nz ? -1 : k * g.nx + i
  }
  const room = new Set<number>()
  for (let k = 0; k < g.nz; k++)
    for (let i = 0; i < g.nx; i++) {
      const x = g.x0 + (i + 0.5) * CELL
      const z = g.z0 + (k + 0.5) * CELL
      if (g.open[k * g.nx + i] && inRoom(p, x, z, all)) room.add(k * g.nx + i)
    }
  const [ex, ez] = entranceOf(p, all)
  const start = cellOf(ex, ez)
  const doorOpen = room.has(start)
  const seen = new Set<number>()
  if (doorOpen) {
    const q = [start]
    seen.add(start)
    while (q.length) {
      const c = q.pop()!
      const i = c % g.nx
      for (const n of [c - 1, c + 1, c - g.nx, c + g.nx]) {
        if (n < 0 || seen.has(n) || !room.has(n)) continue
        if ((n === c - 1 && i === 0) || (n === c + 1 && i === g.nx - 1)) continue
        seen.add(n)
        q.push(n)
      }
    }
  }
  return { open: room.size, cutOff: room.size - seen.size, doorOpen }
}
