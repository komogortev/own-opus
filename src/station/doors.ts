/**
 * The sliding doors of layout v3.2 as data (owner order O40, 2026-12-04: "We need proper sliding doors for all
 * premises"). One door per pavilion street door (the reception's is the 4 m main gate) and one per inner door (a
 * satellite into its host), each in the wall gap `sectorLayout.ts` cuts for it. The runtime (leaves, colliders,
 * approach) is `SlidingDoors.ts`; the look is `doorMesh.ts`.
 *
 * Access is a rule per door `[proposal]`:
 *  - `all`: opens for every body that walks up (player and NPCs), the default;
 *  - `keyholders`: only the station's own people (`Archetype.keys`, `CharacterMover.holdsKeys`);
 *  - `locked`: never opens (office 3: `PavilionRole.locked`).
 * A door whose street gate is closed (`venueGates.ts`: the Opening's lab doors, the main gate) admits only keyholders
 * while it stays closed, as the gate itself does; the gate's own collider is unchanged.
 *
 * The key-card light (scene detail grade plan §7, O19) is not built here: each door carries its mount (on top of the
 * room's nameplate, `plateLightMount`) and the runtime calls `SlidingDoors.onLight` on every change of state.
 */
import { DOOR_W, PAVILIONS, doorOf, innerDoor, innerDoorOf, nameplates, overlapping, ownsShared, toWorld, wallTangentAt, type Pavilion } from './pavilions'
import { plateLightMount } from './pavilionMesh'
import { CROSS_DOOR_GAP, DOCK_DOOR_GAP, SECTOR, UNDERDECK_DOOR, deckFloorY } from './sectorLayout'
import { PASSAGE, RING_ROOM, segmentBearing } from './passages'
import { EXTERIOR } from '@/entities/defs/stationExterior'

export type DoorRule = 'all' | 'keyholders' | 'locked'

/** Per-door overrides of the default rule (`all`, or `locked` for a locked pavilion). Empty in the build: data for later. */
export const DOOR_RULES: Readonly<Record<string, DoorRule>> = {}

/** Leaf height, m `[proposal]`: the gate panels' 3 m, under the pavilion's 4 m roof. */
export const DOOR_LEAF_H = 3

export interface DoorSpec {
  /** Street door: the pavilion id; inner door: `<host>|<satellite>`; a technical door: its own id (`underdeck`). */
  id: string
  /** `technical`: a door of the station's structure, not of a pavilion (the underdeck's, O98). */
  kind: 'street' | 'main' | 'inner' | 'technical'
  /** The pavilions on either side (one for a street door). */
  pavilions: string[]
  deck: number
  /** Centre of the opening on the wall line, station-local x, z. */
  x: number
  z: number
  /** Unit vector along the opening (the leaves slide along it). */
  t: [number, number]
  /** Unit vector across the opening, out of the pavilion whose wall it is. */
  n: [number, number]
  width: number
  rule: DoorRule
  /** The venue gate on this door, if any. */
  gate?: string
  /** The floor under the door when it is not its deck's (the passages' doors, `passages.ts`), station y. */
  floorY?: number
  /** Where the key-card light mounts, or null (a door without a nameplate). */
  light: { x: number; y: number; z: number; normal: readonly [number, number] } | null
}

const unit = (x: number, z: number): [number, number] => {
  const L = Math.hypot(x, z)
  return [x / L, z / L]
}

/**
 * A door's rule: the override, else `locked` for a locked pavilion, else `all`. A locked pavilion's street door also
 * has a FIXED leaf in the layout (`SectorBox.doorLeaf`: solid, on the nav grid), so an override that unlocks it would
 * change only the sliding leaves and the light: refused until the key-card slice lifts that leaf too.
 */
function ruleOf(id: string, locked: boolean, rules: Readonly<Record<string, DoorRule>>): DoorRule {
  const r = rules[id]
  if (locked && r && r !== 'locked') throw new Error(`door ${id}: its fixed locked leaf is static (sectorLayout); unlocking it needs the key-card slice`)
  return r ?? (locked ? 'locked' : 'all')
}

/** The doors of a pavilion list; `rules` override the default rule per door id. */
export function buildDoors(all: readonly Pavilion[] = PAVILIONS, rules: Readonly<Record<string, DoorRule>> = DOOR_RULES): DoorSpec[] {
  const plates = nameplates(all)
  const out: DoorSpec[] = []
  for (const p of all) {
    const d = doorOf(p)
    if (!d) continue
    const [ux, uz] = toWorld(p, 1, p.rz)
    const plate = plates.find((q) => q.id === p.id && q.by === 'street')
    out.push({
      id: p.id,
      kind: p.role.door === 'main' ? 'main' : 'street',
      pavilions: [p.id],
      deck: p.deck,
      x: d.x,
      z: d.z,
      t: unit(ux - d.x, uz - d.z),
      n: unit(...d.out),
      width: d.width,
      rule: ruleOf(p.id, !!p.role.locked, rules),
      ...(p.role.gate ? { gate: p.role.gate } : {}),
      light: plate ? plateLightMount(plates, p.id, deckFloorY) : null,
    })
  }
  // Inner doors: on the shared-wall owner's ellipse (the smaller pavilion), as `sectorLayout.ts` cuts them.
  for (const p of all) {
    for (const q of overlapping(p, all)) {
      if (!ownsShared(p, q) || !innerDoor(p.id, q.id)) continue
      const c = innerDoorOf(p, q)
      const t = wallTangentAt(p, c.x, c.z)
      let n: [number, number] = [-t[1], t[0]]
      if (n[0] * (c.x - p.x) + n[1] * (c.z - p.z) < 0) n = [-n[0], -n[1]]
      const id = `${q.id}|${p.id}`
      const plate = plates.find((k) => k.id === p.id && k.by === 'inner')
      out.push({
        id,
        kind: 'inner',
        pavilions: [q.id, p.id],
        deck: p.deck,
        x: c.x,
        z: c.z,
        t,
        n,
        width: DOOR_W,
        rule: ruleOf(id, !!(p.role.locked || q.role.locked), rules),
        light: plate ? plateLightMount(plates, p.id, deckFloorY) : null,
      })
    }
  }
  return out
}

/**
 * The technical doors: in the structure's own walls, not a pavilion's (no nameplate, no key-card light mount yet).
 * O98 (owner 2026-12-05): the underdeck workshop's door in the spawn room's west wall, at the bottom of the lift. Its
 * rule is `all` `[assumed]` (ledger Q60): he may walk in to the mechanic; the key-card slice (Q26) may make it
 * `keyholders` with one override in `DOOR_RULES`.
 */
export function technicalDoors(rules: Readonly<Record<string, DoorRule>> = DOOR_RULES): DoorSpec[] {
  const d = UNDERDECK_DOOR
  return [{ id: 'underdeck', kind: 'technical', pavilions: [], deck: 0, x: d.x, z: d.z, t: [0, 1], n: [-1, 0], width: d.width, rule: ruleOf('underdeck', false, rules), light: null }]
}

/**
 * The passages' doors (owner 2026-12-07, `passages.ts`): the spawn room's dock door (O59's door, now open to the
 * vestibule and the −z spoke), its north door onto the underdeck cross, and each dock's transfer hall door, in the hall's inner wall (`hall-1`…`hall-4`, dock n on
 * `EXTERIOR.docks[n − 1]`). Rule `all` `[assumed]`: the collar's own hatch stays shut (the docking contract's).
 */
export function passageDoors(rules: Readonly<Record<string, DoorRule>> = DOOR_RULES): DoorSpec[] {
  const dock: DoorSpec = { id: 'dock', kind: 'technical', pavilions: [], deck: 0, x: DOCK_DOOR_GAP.x, z: SECTOR.spawnRoom.z0, t: [1, 0], n: [0, -1], width: DOCK_DOOR_GAP.width, rule: ruleOf('dock', false, rules), light: null }
  // the spawn room's north door onto the underdeck cross (owner 2026-12-07)
  const cross: DoorSpec = { id: 'cross', kind: 'technical', pavilions: [], deck: 0, x: CROSS_DOOR_GAP.x, z: SECTOR.spawnRoom.z1, t: [1, 0], n: [0, 1], width: CROSS_DOOR_GAP.width, rule: ruleOf('cross', false, rules), light: null }
  const halls = EXTERIOR.docks.map((th, i): DoorSpec => {
    const r = PASSAGE.hallIn + PASSAGE.wall / 2
    const id = `hall-${i + 1}`
    return { id, kind: 'technical', pavilions: [], deck: 0, floorY: PASSAGE.floorY, x: r * Math.sin(th), z: r * Math.cos(th), t: [Math.cos(th), -Math.sin(th)], n: [Math.sin(th), Math.cos(th)], width: 2 * PASSAGE.half, rule: ruleOf(id, false, rules), light: null }
  })
  // the gates out of the station body: one in the underdeck's hull wall on each spoke (owner 2026-12-08: "The exit out
  // of station body needs a gate opening door")
  const gates = EXTERIOR.spokes.map((th, i): DoorSpec => {
    const r = PASSAGE.hull + PASSAGE.wall / 2
    const id = `gate-${i + 1}`
    return { id, kind: 'technical', pavilions: [], deck: 0, floorY: PASSAGE.floorY, x: r * Math.sin(th), z: r * Math.cos(th), t: [Math.cos(th), -Math.sin(th)], n: [Math.sin(th), Math.cos(th)], width: 2 * PASSAGE.half, rule: ruleOf(id, false, rules), light: null }
  })
  // the ring's doors: one at each joint, in the −x end wall of the room after it (owner 2026-12-08: "With transitional
  // doors on the black sections between the rooms")
  const ring = Array.from({ length: PASSAGE.segments }, (_, k): DoorSpec => {
    const th = segmentBearing(k)
    const u = -(RING_ROOM.half + PASSAGE.wall / 2)
    const [n, t] = [[Math.sin(th), Math.cos(th)], [Math.cos(th), -Math.sin(th)]] as const
    const id = `ring-${k}`
    return { id, kind: 'technical', pavilions: [], deck: 0, floorY: PASSAGE.floorY, x: PASSAGE.ring * n[0] + u * t[0], z: PASSAGE.ring * n[1] + u * t[1], t: [n[0], n[1]], n: [t[0], t[1]], width: 2 * PASSAGE.half, rule: ruleOf(id, false, rules), light: null }
  })
  return [dock, cross, ...halls, ...gates, ...ring]
}

/** The floor a door stands on, station y. */
export const doorFloorY = (s: DoorSpec) => s.floorY ?? deckFloorY(s.deck)

export const DOORS: readonly DoorSpec[] = [...buildDoors(), ...technicalDoors(), ...passageDoors()]

/** May a body (`keys`: the station's own people) open `door` now? `gateClosed` reads the venue's gate state. */
export function mayEnter(door: DoorSpec, body: { keys: boolean }, gateClosed: (gate: string) => boolean): boolean {
  if (door.rule === 'locked') return false
  if (door.rule === 'keyholders' || (door.gate && gateClosed(door.gate))) return body.keys
  return true
}
