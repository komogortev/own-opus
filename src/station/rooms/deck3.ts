/**
 * Deck 3 at the base grade (owner order O84, playthrough 2026-12-05 round 2: "deck 3 needs dressing: the observation
 * room is empty, the roof garden is empty; washrooms fine"): his observation room, the roof garden and the terrace bar.
 * The washrooms are `washrooms.ts`. The terrace floor round the atrium (the `obs-deck` volume, the Zoo's gallery and the
 * staff's terrace spots) is not a room and stays open.
 *
 * - Observation room (`obs3`, his thread: the pilot's view "the outside made vast", SCENARIO §4): a telescope and two
 *   viewing scopes before the outer glass, a row of four loungers facing it, a sofa group at one end, a star chart at
 *   the other, lamps and plants.
 * - Roof garden (`gar3`): planter beds along the glass, three trees in tubs, benches beside them, a stepping-stone path
 *   from the street door to the middle.
 * - Terrace bar (`bar3`, "sky ceiling"): the back bar and its counter on the outer glass, five stools, four tables of
 *   two, two loungers, plants.
 *
 * Every position is `[proposal]`.
 */
import type { RoomSpec } from './types'

/** A seating group against the wall at `t`: a sofa, a low table before it, an armchair each side. */
const group = (k: string, t: number) => [
  { key: `${k}-sofa`, def: 'amen.sofa.b', at: 'wall' as const, t },
  { key: `${k}-table`, def: 'amen.low-table', at: 'by' as const, parent: `${k}-sofa`, anchor: 'base', out: 1.25, turn: 0 },
  { key: `${k}-arm-1`, def: 'amen.armchair.b', at: 'by' as const, parent: `${k}-table`, anchor: 'base', dx: -1.15, out: 0, turn: Math.PI / 2 },
  { key: `${k}-arm-2`, def: 'amen.armchair.b', at: 'by' as const, parent: `${k}-table`, anchor: 'base', dx: 1.15, out: 0, turn: -Math.PI / 2 },
]

/** A café table of two at (u, v). */
const tableOfTwo = (k: string, u: number, v: number) => [
  { key: `${k}`, def: 'amen.cafe-table', at: 'floor' as const, u, v, yaw: 0 },
  { key: `${k}-a`, def: 'amen.cafe-chair', at: 'by' as const, parent: k, anchor: 'base', dx: -0.72, out: 0, turn: Math.PI / 2 },
  { key: `${k}-b`, def: 'amen.cafe-chair', at: 'by' as const, parent: k, anchor: 'base', dx: 0.72, out: 0, turn: -Math.PI / 2 },
]

/**
 * The observation room sits at 45° to the station's axes (its long axis runs round the core at (−32, 32)), and the
 * crowd's 1 m grid closes a turned item's world-axis box: a lounger turned with the room closes about twice its
 * footprint and a row of them walls the window off. Turned ±45° in the room frame, they stand square to the grid (and
 * fan toward the glass).
 */
const SQUARE = Math.PI / 4

export const OBS3_SPEC: RoomSpec = {
  archetype: 'lounge',
  items: [
    { key: 'telescope', def: 'amen.telescope', at: 'floor', u: 0, v: -0.6, yaw: SQUARE },
    { key: 'scope-1', def: 'prop.viewing-scope', at: 'floor', u: -0.42, v: -0.55, yaw: SQUARE },
    { key: 'scope-2', def: 'prop.viewing-scope', at: 'floor', u: 0.42, v: -0.55, yaw: -SQUARE },
    ...[-0.36, -0.12, 0.12, 0.36].map((u, i) => ({ key: `lounger-${i + 1}`, def: 'amen.lounger', at: 'floor' as const, u, v: -0.2, yaw: u < 0 ? -SQUARE : SQUARE })),
    ...group('g', 0.25),
    { key: 'chart', def: 'amen.star-chart', at: 'wall', t: -0.25 },
    { key: 'lamp-1', def: 'amen.floor-lamp', at: 'wall', t: 0.15 },
    { key: 'lamp-2', def: 'amen.floor-lamp', at: 'wall', t: -0.15 },
    { key: 'tree-1', def: 'amen.planter-tree', at: 'wall', t: 0.36 },
    { key: 'tree-2', def: 'amen.planter-tree', at: 'wall', t: -0.36 },
  ],
}

export const GAR3_SPEC: RoomSpec = {
  archetype: 'garden',
  items: [
    ...[0.36, 0.5, 0.64].map((t, i) => ({ key: `bed-${i + 1}`, def: 'garden.bed', at: 'wall' as const, t, gap: 0.2 })),
    { key: 'bed-4', def: 'garden.bed', at: 'wall', t: 0.22, gap: 0.2 },
    { key: 'bed-5', def: 'garden.bed', at: 'wall', t: -0.22, gap: 0.2 },
    { key: 'tree-1', def: 'garden.tree', at: 'floor', u: -0.42, v: -0.1 },
    { key: 'tree-2', def: 'garden.tree', at: 'floor', u: 0.42, v: -0.1 },
    { key: 'tree-3', def: 'garden.tree', at: 'floor', u: 0, v: -0.42 },
    { key: 'bench-1', def: 'garden.bench', at: 'by', parent: 'tree-1', anchor: 'base', dx: 0, out: -1.4, turn: Math.PI },
    { key: 'bench-2', def: 'garden.bench', at: 'by', parent: 'tree-2', anchor: 'base', dx: 0, out: -1.4, turn: Math.PI },
    { key: 'bench-3', def: 'garden.bench', at: 'floor', u: 0, v: 0.05, yaw: Math.PI },
    // The stepping stones: from just inside the door's clearance to the middle (visual only).
    ...[0.62, 0.5, 0.38, 0.26].map((v, i) => ({ key: `stone-${i + 1}`, def: 'garden.stone', at: 'floor' as const, u: (i % 2 ? 0.02 : -0.02), v, yaw: i * 0.4 })),
    ...[-0.2, 0.2].map((u, i) => ({ key: `stone-${i + 5}`, def: 'garden.stone', at: 'floor' as const, u, v: 0.16, yaw: i * 0.7 })),
  ],
}

export const BAR3_SPEC: RoomSpec = {
  archetype: 'hospitality',
  items: [
    { key: 'back-bar', def: 'amen.back-bar', at: 'wall', t: 0.5 },
    { key: 'counter', def: 'amen.bar-counter', at: 'by', parent: 'back-bar', anchor: 'base', out: 1.5, turn: 0 },
    ...[-1.0, -0.5, 0, 0.5, 1.0].map((dx, i) => ({ key: `stool-${i + 1}`, def: 'amen.bar-stool', at: 'by' as const, parent: 'counter', out: 0.75, dx })),
    ...tableOfTwo('table-1', -0.55, 0.0),
    ...tableOfTwo('table-2', 0.55, 0.0),
    ...tableOfTwo('table-3', -0.3, 0.38),
    ...tableOfTwo('table-4', 0.3, 0.38),
    { key: 'lounger-1', def: 'amen.lounger', at: 'wall', t: 0.32 },
    { key: 'lounger-2', def: 'amen.lounger', at: 'wall', t: 0.68 },
    { key: 'tree-1', def: 'amen.planter-tree', at: 'wall', t: 0.2 },
    { key: 'tree-2', def: 'amen.planter-tree', at: 'wall', t: -0.2 },
    { key: 'lamp', def: 'amen.floor-lamp', at: 'wall', t: 0.4 },
  ],
}

export const DECK3_SPECS: Readonly<Record<string, RoomSpec>> = { obs3: OBS3_SPEC, gar3: GAR3_SPEC, bar3: BAR3_SPEC }
