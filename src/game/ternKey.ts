/**
 * The Tern's key on dock 3's floor (owner 2026-12-08: "you can drop key on the floor in dock near yacht if thats
 * easier"; "Here: I1+I2 core + floor pickup"). The world save seeds the key lying in dock 3's collar chamber, beside
 * the walk line a step in from the hatch the Tern mates at; in reach, the interact key (F) picks it up: the save moves
 * it to the player. A small cyan fob marks it on the floor until then.
 *
 * Wraps the interaction options like the ceiling stand (`ceilingStand.ts`): the nearer point is the one in reach.
 */
import { BoxGeometry, Mesh, MeshBasicMaterial, type Object3D } from 'three'
import { TALK_REACH_M } from '@/episodes/interact'
import type { PromptPoint } from '@/episodes/dayCycle'
import { EXTERIOR } from '@/entities/defs/stationExterior'
import { TERN_KEY, holderItems, keyNear, placeItems, type ItemState, type ItemWhere } from '@/inventory/items'
import { PALETTE } from '@/render/palette'
import { PASSAGE } from '@/station/passages'
import type { InteractionOptions } from './interaction'

export const TERN_KEY_POINT_ID = 'tern-key'
export const TERN_KEY_PLACE = 'dock-3'

/** Where it lies: dock 3's collar chamber floor, 1.3 m in from the hatch, 1.2 m off the axis (station metres). */
export function ternKeyFloorPoint(): [number, number, number] {
  const th = EXTERIOR.docks[2]!
  const r = PASSAGE.collarFace - 1.3
  const side = 1.2
  return [r * Math.sin(th) + side * Math.cos(th), PASSAGE.floorY, r * Math.cos(th) - side * Math.sin(th)]
}

/**
 * Where Free roam starts him (owner 2026-12-14: "set new spawning in the dock3 near the key"): dock 3's collar chamber
 * in its inner rim's doorway (0.2 m past the arm's end), on the axis, 1.6 m from the key; facing out toward the hatch the Tern mates at, the key ahead
 * of him off the axis. Station metres; `heading` horizontal and unit.
 */
export function dock3Spawn(): { feet: [number, number, number]; heading: [number, number, number] } {
  const th = EXTERIOR.docks[2]!
  const r = PASSAGE.collarFace - 2.4
  const feet: [number, number, number] = [r * Math.sin(th), PASSAGE.floorY, r * Math.cos(th)]
  // aim at the hatch, half the key's offset to its side: the key and the hatch both in view
  const [kx, , kz] = ternKeyFloorPoint()
  const hr = PASSAGE.collarFace
  const ax = hr * Math.sin(th) + (kx - (PASSAGE.collarFace - 1.3) * Math.sin(th)) / 2
  const az = hr * Math.cos(th) + (kz - (PASSAGE.collarFace - 1.3) * Math.cos(th)) / 2
  const dx = ax - feet[0]
  const dz = az - feet[2]
  const n = Math.hypot(dx, dz)
  return { feet, heading: [dx / n, 0, dz / n] }
}

/** The station layer's start for a mount: Free roam at dock 3; a Mozart run (`autoStart`) by the lift (its director places him). */
export const spawnFor = (autoStart: boolean): ReturnType<typeof dock3Spawn> | undefined => (autoStart ? undefined : dock3Spawn())

/** A fresh save's key: on dock 3's floor. */
export const ternKeySeed = (): ItemState => ({ item: TERN_KEY.id, where: { holder: 'place', place: TERN_KEY_PLACE, point: ternKeyFloorPoint() }, since: 0 })

/** What the key pickup needs of the save. */
export interface KeySave {
  items(): readonly ItemState[]
  move(item: string, where: ItemWhere, now: number): void
}

/** The key as a point in reach of `feet` while it lies on the floor (same deck, within talk reach). */
export function ternKeyReach(save: KeySave, feet: { x: number; y: number; z: number }): (PromptPoint & { d: number }) | undefined {
  const lying = placeItems(save.items(), TERN_KEY_PLACE).find((s) => s.item === TERN_KEY.id)
  if (!lying) return undefined
  const [x, y, z] = lying.where.point
  if (Math.abs(feet.y - y) >= 2) return undefined
  const d = Math.hypot(feet.x - x, feet.z - z)
  if (d > TALK_REACH_M) return undefined
  return { id: TERN_KEY_POINT_ID, y, x, z, r: TALK_REACH_M, speaker: TERN_KEY.label, prompt: 'Pick up the Tern key', d }
}

/** A door the key opens (dock 3's hatch): its sill and its target. */
export interface KeyDoor {
  readonly sill: readonly [number, number, number]
  setTarget(open: boolean): void
}

/** The door opens while the player holds the key within its reach of the sill (owner: "the doors not open if key is not close"). */
export function keyOpens(save: KeySave, feet: { x: number; y: number; z: number }, door: KeyDoor): boolean {
  const held = holderItems(save.items(), { holder: 'player' }).some((s) => s.item === TERN_KEY.id)
  return held && keyNear([feet.x, feet.y, feet.z], door.sill)
}

/**
 * `fob`: redrawn when the key moves (only the pickup moves it here). `door`: re-aimed at every pick (the interaction's
 * refresh), the key being on the player's feet.
 */
export function withTernKey(save: KeySave, now: () => number, o: InteractionOptions, fob?: { update(): void }, door?: KeyDoor): InteractionOptions {
  let last: { id: string } | undefined
  return {
    ...o,
    point: () => {
      if (door) door.setTarget(keyOpens(save, o.feet(), door))
      const other = o.point()
      const own = ternKeyReach(save, o.feet())
      last = !own ? other : !other || own.d < other.d ? own : other
      return last as ReturnType<InteractionOptions['point']>
    },
    usePoint: () => {
      if (last?.id !== TERN_KEY_POINT_ID) return o.usePoint()
      save.move(TERN_KEY.id, { holder: 'player' }, now())
      fob?.update()
      o.story.say('tern key: picked up from dock 3’s floor')
    },
  }
}

/** The fob on the floor while the key lies there; `update` each frame hides it once taken. */
export function ternKeyFob(parent: Object3D, save: KeySave): { update(): void; dispose(): void } {
  const mat = new MeshBasicMaterial({ color: PALETTE['tmpl.glow.cyan'] })
  const mesh = new Mesh(new BoxGeometry(0.3, 0.06, 0.14), mat)
  mesh.name = 'tern-key-fob'
  parent.add(mesh)
  const update = () => {
    const lying = placeItems(save.items(), TERN_KEY_PLACE).find((s) => s.item === TERN_KEY.id)
    mesh.visible = !!lying
    if (lying) mesh.position.set(lying.where.point[0], lying.where.point[1] + 0.03, lying.where.point[2])
  }
  update()
  return {
    update,
    dispose: () => {
      mesh.removeFromParent()
      mesh.geometry.dispose()
      mat.dispose()
    },
  }
}
