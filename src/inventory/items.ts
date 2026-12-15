/**
 * Items and where they are (inventory plan I1, `docs/plans/inventory.md`; owner 2026-12-08: "World save, persisted",
 * "the doors not open if key is not close", "no money yet", and for the station world "Here: I1+I2 core + floor
 * pickup"). An item is a def plus a state: who holds it, or the point of a place where it lies. The player's inventory
 * is the items he holds. Imports nothing (a guard test): the save, the world and the game all read it.
 */

/** What an item is: static data, one def per kind of thing. */
export interface ItemDef {
  id: string
  /** v1 has one kind; the union grows per need (no wallet, no currency: "no money yet"). */
  kind: 'key'
  label: string
  /** For a key: what it opens (the vehicle's doors and helm read it). */
  opens?: { vehicle: string }
  /** One per save. */
  unique: boolean
}

/** Where one item is: carried by someone, or lying at a point of a place (station metres for the station). */
export type ItemWhere =
  | { holder: 'player' }
  | { holder: 'npc'; npc: string }
  | { holder: 'place'; place: string; point: [number, number, number] }

export interface ItemState {
  item: string
  where: ItemWhere
  /** World seconds when it got there. */
  since: number
}

export const TERN_KEY: ItemDef = { id: 'tern-key', kind: 'key', label: 'Tern key', opens: { vehicle: 'tern' }, unique: true }

export const ITEM_DEFS: Readonly<Record<string, ItemDef>> = { [TERN_KEY.id]: TERN_KEY }

/** The items a holder carries (the player's inventory: `holderItems(items, { holder: 'player' })`). */
export function holderItems(items: readonly ItemState[], who: { holder: 'player' } | { holder: 'npc'; npc: string }): ItemState[] {
  return items.filter((s) => s.where.holder === who.holder && (who.holder === 'player' || (s.where.holder === 'npc' && s.where.npc === who.npc)))
}

/** The items lying in a place. */
export function placeItems(items: readonly ItemState[], place: string): (ItemState & { where: { holder: 'place' } })[] {
  return items.filter((s): s is ItemState & { where: { holder: 'place' } } => s.where.holder === 'place' && s.where.place === place)
}

/** The key's reach to a door or helm, m ([proposal] in the plan: a little more than the yard doors' approach). */
export const KEY_REACH_M = 3

/** The key is close enough to open: within `reach` of the door's centre (owner: "the doors not open if key is not close"). */
export function keyNear(key: readonly [number, number, number], door: readonly [number, number, number], reach = KEY_REACH_M): boolean {
  return Math.hypot(key[0] - door[0], key[1] - door[1], key[2] - door[2]) <= reach
}

/** A copy of `items` with `item` moved to `where` at `now`; a unique item not yet listed is added there. */
export function moveItem(items: readonly ItemState[], item: string, where: ItemWhere, now: number): ItemState[] {
  const next: ItemState = { item, where: cloneWhere(where), since: now }
  const at = items.findIndex((s) => s.item === item)
  if (at < 0) return [...items, next]
  return items.map((s, i) => (i === at ? next : s))
}

const cloneWhere = (w: ItemWhere): ItemWhere => (w.holder === 'place' ? { ...w, point: [...w.point] } : { ...w })
