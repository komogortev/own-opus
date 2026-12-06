/**
 * The room dresser's data (scene detail grade, plan `docs/plans/scene-detail-grade.md`, slice 0). Three-free.
 *
 * A room spec lists what a room of its archetype holds at the base grade, in the room's own frame: u along the
 * pavilion's long axis, v toward the core (the street door is at v = +rz), both as FRACTIONS of the semi-axes, so a
 * `PAVILION_SCALE` change moves the furniture with the walls. The solver (`solve.ts`) turns a spec into `Placement`s
 * for `EntityWorld`, seeded by the pavilion id: the same build gives the same room.
 */

/** The archetypes of plan §3 (from the pavilion glass class and label). */
export type Archetype =
  | 'medical'
  | 'freezer-reserved'
  | 'lodging'
  | 'shower'
  | 'office'
  | 'archive'
  | 'technical'
  | 'washroom'
  | 'hospitality'
  | 'lounge'
  | 'auditorium'
  | 'retail'
  | 'reception'
  | 'security'
  | 'garden'
  | 'music'

/** The detail grade (plan §2). `prototype` = story anchors only (today's rooms); `base` = function-complete. */
export type DetailGrade = 'prototype' | 'base'

interface ItemBase {
  /** Unique in the spec; children name their parent by it; the instance id is `room:<pavilion>:<key>`. */
  key: string
  /** The EntityDef id. */
  def: string
  /** Probability (0–1) the seed keeps this item; absent = always. A dropped parent drops its children. */
  optional?: number
  /** Gap kept to the room's worn / fixed boxes, m. Default `OBSTACLE_GAP`; a bedside table stands closer to its bed. */
  clearWorn?: number
}

/**
 * Against the glass wall: at parameter `t` (turns round the ellipse, counted from the street door, positive toward
 * +u), back to the wall, front (local −z) toward the room. Pushed inward until the footprint clears the glass.
 */
export interface WallItem extends ItemBase {
  at: 'wall'
  t: number
  /** Extra gap from the glass, m. Default 0. */
  gap?: number
}

/** Free on the floor at (u, v) fractions of (rx, rz), turned `yaw` rad in the room frame (0 = front faces −v, away from the door). */
export interface FloorItem extends ItemBase {
  at: 'floor'
  u: number
  v: number
  yaw?: number
}

/** On a parent's anchor (a mug on the desk's `top`), shifted (dx, dz) in the parent's frame, turned `yaw` more. */
export interface OnItem extends ItemBase {
  at: 'on'
  parent: string
  anchor: string
  dx?: number
  dz?: number
  yaw?: number
}

/** Beside a parent (a chair at a desk): `out` m from the parent's anchor along its front, turned `turn` rad. May overlap the parent. */
export interface ByItem extends ItemBase {
  at: 'by'
  parent: string
  /** Default 'front'. */
  anchor?: string
  out: number
  /** Default π (facing the parent). */
  turn?: number
  /** Sideways shift in the parent's frame, m. */
  dx?: number
}

export type RoomItem = WallItem | FloorItem | OnItem | ByItem

/** A fixed point the story needs (a bed's side, a prompt): kept clear within `r` m, with a 1.2 m path from the door. */
export interface StoryAnchor {
  key: string
  u: number
  v: number
  r: number
}

export interface RoomSpec {
  archetype: Archetype
  items: readonly RoomItem[]
  story?: readonly StoryAnchor[]
  /** The seed may mirror the room across its v axis (u → −u). Default false. */
  mirror?: boolean
}
