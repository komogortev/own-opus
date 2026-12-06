/**
 * The seven guest lodgings (`lodnw`, `lodw1–3`, `lodsw1–3`) at the base grade (scene detail grade slice 3, plan
 * `docs/plans/scene-detail-grade.md` §3, §7). Hotel rooms nobody lives in (STATION-PROGRAM: "he is the only permanent
 * inhabitant"), so they read as **made up and empty**: no personal object, a towel set on the bed.
 *
 * Zones, as his room: *sleep* (bed against the outer glass, bedside table and lamp at its head), *store* (wardrobe,
 * luggage rack), *work* (writing desk, chair, a desk lamp), *wash* (shower cabin and basin in the far corner, a towel
 * rail, a frosted partition screening the cabin from the room), a rug in the middle.
 *
 * Seeded variety (§4: one seed per pavilion, never on story anchors): the solver's mirror (`mirror: true`); here, from
 * a second seed `lodging:<id>`, the duvet slot and the rug's slot (each a pair); the rug, the luggage rack and a book
 * on the desk are optional items the solver's seed keeps or drops.
 *
 * Every position is `[proposal]`.
 */
import { createRng, normalizeSeed } from '@/prefabs/random'
import type { RoomSpec } from './types'

export const LODGINGS = ['lodnw', 'lodw1', 'lodw2', 'lodw3', 'lodsw1', 'lodsw2', 'lodsw3'] as const

/** The spec of one lodging: the same zones, its own duvet and rug slots. */
export function lodgingSpec(id: string): RoomSpec {
  const rng = createRng(normalizeSeed(`lodging:${id}`))
  const bed = rng() < 0.5 ? 'lodge.guest-bed' : 'lodge.guest-bed.b'
  const rug = rng() < 0.5 ? 'lodge.rug' : 'lodge.rug.b'
  return {
    archetype: 'lodging',
    mirror: true,
    items: [
      // Sleep: the bed's head against the outer glass, the bedside table beside its head.
      { key: 'bed', def: bed, at: 'wall', t: 0.42 },
      { key: 'towels', def: 'lodge.towel-set', at: 'on', parent: 'bed', anchor: 'top', yaw: 0.1 },
      { key: 'bedside', def: 'lodge.bedside', at: 'by', parent: 'bed', anchor: 'base', dx: -0.85, out: -0.55, turn: 0 },
      { key: 'bed-lamp', def: 'lodge.bed-lamp', at: 'on', parent: 'bedside', anchor: 'top' },
      // Store: the wardrobe on the wall toward the door, the luggage rack beside it.
      { key: 'wardrobe', def: 'lodge.wardrobe', at: 'wall', t: 0.2 },
      { key: 'rack', def: 'lodge.luggage-rack', at: 'by', parent: 'wardrobe', anchor: 'base', dx: 0.95, out: 0.05, turn: 0, optional: 0.7 },
      // Work: the writing desk on the outer glass, between the bed and the wash end (t wraps: 0.53 ≡ −0.47).
      { key: 'desk', def: 'lodge.desk', at: 'wall', t: 0.53 },
      { key: 'chair', def: 'lodge.chair', at: 'by', parent: 'desk', out: 0.3 },
      { key: 'desk-lamp', def: 'med.desk-lamp', at: 'on', parent: 'desk', anchor: 'top', dx: 0.45, dz: 0.16, yaw: -0.4 },
      { key: 'book', def: 'lodge.book', at: 'on', parent: 'desk', anchor: 'top', dx: -0.3, dz: 0.05, yaw: 0.25, optional: 0.5 },
      // Wash: the cabin in the far end, a frosted screen standing before it (a way round each side), the basin on the
      // door side, the towel rail on the outer side.
      { key: 'shower', def: 'lodge.shower', at: 'wall', t: -0.25 },
      { key: 'screen', def: 'lodge.partition', at: 'by', parent: 'shower', anchor: 'base', out: 1.05, turn: 0 },
      { key: 'basin', def: 'lodge.vanity', at: 'wall', t: -0.12 },
      { key: 'rail', def: 'lodge.towel-rail', at: 'wall', t: -0.36 },
      // A rug in the middle.
      { key: 'rug', def: rug, at: 'floor', u: -0.15, v: -0.15, yaw: 0, optional: 0.6 },
    ],
  }
}

export const LODGING_SPECS: Readonly<Record<string, RoomSpec>> = Object.fromEntries(LODGINGS.map((id) => [id, lodgingSpec(id)]))
