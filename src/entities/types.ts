/**
 * Entity descriptors (Spec B §2, `docs/specs/entities-prefabs-scenarios.md`): plain typed data a scene declares and
 * `EntityWorld` builds. An `EntityDef` is a reusable kind ("a bed"); a `Placement` puts one instance with a stable id.
 * No raw colours (ART-PROFILE P1: palette slots), primitives only (P4), behaviours declared, not wired by hand.
 * This module is three-free.
 */

export type Vec3 = [number, number, number]

/** Unit primitives, base at y = 0 (a part's `at` is where it stands). Low segment counts = facets (P4). */
export type Primitive =
  | { kind: 'box' }
  | { kind: 'cylinder'; segments: 6 | 8 | 12 | 20 }
  | { kind: 'cone'; segments: 4 | 5 | 6 | 8 }
  | { kind: 'ico'; detail: 0 | 1 }
  /** Seeded vertex jitter: made only by a theme (Spec B §5, slice E5); a plain def that uses it fails. */
  | { kind: 'jitter'; base: 'ico' | 'box'; variant: number }
  | KitPrimitive

/**
 * The shape kit (owner 2026-12-04, "shape kit in entities"; first used by figures v2): profiled shapes in code, every
 * one faceted (flat normals, few sides; P4) and built by `kit.ts`. In a def a kit shape keeps to the unit cell like
 * the other primitives (x, z in [−0.5, 0.5], y in [0, 1]; `validate.ts` checks it), so bounds, colliders and corner AO
 * hold. Code that builds geometry itself (`characters/`) may turn any profile.
 */
export type KitPrimitive =
  /** A profile of [radius, y] points turned round the y axis with `sides` facets (odd: a flat face at the front, −z). */
  | { kind: 'lathe'; sides: number; profile: readonly (readonly [r: number, y: number])[] }
  /** A flat or coned ring: its inner edge at height `lift`, its outer edge at y = 0 (a brim, a collar, a rim). */
  | { kind: 'ring'; sides: number; inner: number; outer: number; lift?: number }
  /** A closed outline of [x, y] points extruded through z from −0.5 to 0.5 (a sign, a shoe, a bracket). */
  | { kind: 'extrude'; outline: readonly (readonly [x: number, y: number])[] }
  /** A faceted dome: the sphere of radius 0.5 round (0, 0.5, 0) from its top pole down to the polar angle `cover`. */
  | { kind: 'cap'; sides: number; rings: number; cover: number }

/** The kit's kinds. */
export const KIT_KINDS = ['lathe', 'ring', 'extrude', 'cap'] as const

/** Closed list (Spec B §3.2). A new variant is a code change in the builder, never a free string. */
/** `gloss`: lit with a specular highlight (Phong), for surfaces that glint toward the star (solar cells, owner 2026-12-08). */
export const SHADER_VARIANTS = ['toon', 'glass', 'unlit', 'gloss'] as const
export type ShaderVariant = (typeof SHADER_VARIANTS)[number]

export interface Part {
  /** Unique in the def; behaviours and anchors refer to it. */
  name: string
  prim: Primitive
  /** Base point, entity-local m. */
  at: Vec3
  /** Scale of the unit primitive (box: w, h, d; cylinder: 2r, h, 2r). */
  size: Vec3
  /** Euler XYZ, rad, about the part's base point. */
  rot?: Vec3
  /** A palette slot name, never a hex (P1). */
  slot: string
  /** Default 'toon'. */
  shader?: ShaderVariant
  /** Only with shader 'glass'. */
  opacity?: number
  /** Default: true when the def's collider mode is 'parts' or 'bounds', false when 'none'. */
  collide?: boolean
}

export interface ColliderSpec {
  /** 'parts' = one cuboid per colliding part; 'bounds' = one cuboid round them; 'none' = no collider. */
  mode: 'parts' | 'bounds' | 'none'
  /** A surface the body stands on (a stage). Default false (props). */
  walkable?: boolean
}

/** A declared boolean the scene sets ('cassette.playing'). Using an undeclared one fails at build. */
export type Signal = string

export type BehaviourDecl =
  | { kind: 'spin'; part?: string; axis: 'x' | 'y' | 'z'; radPerS: number; when?: Signal }
  | { kind: 'bob'; part?: string; amp: number; periodS: number; phase?: number | 'seeded'; when?: Signal }
  | { kind: 'sway'; part?: string; axis: 'x' | 'z'; ampRad: number; periodS: number; phase?: number | 'seeded'; when?: Signal }
  | { kind: 'follow-path'; points: Vec3[]; durationS: number; loop: 'once' | 'loop' | 'pingpong'; ease?: 'linear' | 'inOut'; when?: Signal }
  | { kind: 'interactable'; prompt: string; speaker: string; text: string; reach: number; anchor?: string }
  | { kind: 'trigger-zone'; zone: string; box: { at: Vec3; size: Vec3 }; on: 'enter' | 'exit' | 'both' }
  | { kind: 'emissive-pulse'; slot: string; min: number; max: number; periodS: number; when?: Signal }

export interface EntityDef {
  /** 'prop.bed', 'device.cassette'. */
  def: string
  parts: Part[]
  collider: ColliderSpec
  /** 'batch' = instanced with its set; 'unique' = its own Group named by the instance id (moves, checked by name). */
  instancing: 'batch' | 'unique'
  /** Named local points for camera shots (Spec A). Built in: 'base', 'top', 'front' (front = local −z). */
  anchors?: Record<string, Vec3>
  behaviours?: BehaviourDecl[]
  /** The only LOD form in v1 (Spec B §4.5). Any other key fails. */
  lod?: { cullBeyond: number }
  /**
   * 'none' = no toon ramp (three's default 2-tone). Exists only so the four station objects can be rebuilt with no
   * visible change (owner 2026-12-03, Q2 (a)); the ramp is turned on after as its own change.
   */
  ramp?: 'none'
  /** Provenance: '[proposal]', '[stated 2026-12-02]'. */
  note?: string
}

/** 'station' | `pavilion:<id>` | `volume:<id>` — resolved by the scene's `FrameResolver`. */
export type Frame = string

export interface Placement {
  /** Instance id: ^[a-z0-9-]+(:[a-z0-9-]+)*(#\d+)?$, unique in the world. */
  id: string
  def: string
  /** What toggles together (a dressing). Default: the instance id. */
  set?: string
  /** Default 'station'. */
  frame?: Frame
  /** In the frame. */
  at: Vec3
  yaw?: number
  /** Default true. false = position in the frame, axes stay station-aligned (the lab's props, venueDressings.ts:93). */
  turnWithFrame?: boolean
  /** Collider group key. Default: the instance id (a worn dressing uses `dressing:<volume>`). */
  colliderGroup?: string
}

export interface Pose {
  position: Vec3
  yaw: number
}

export interface FrameTransform {
  origin: Vec3
  yaw: number
}
/** Returns a frame's origin and yaw in station space; throws on an unknown frame. */
export type FrameResolver = (frame: Frame) => FrameTransform

/** Structurally a `SectorBox` (station/sectorLayout.ts), so `VenueColliders` is a `ColliderPort` without an import. */
export interface ColliderBox {
  kind: 'prop'
  center: Vec3
  half: Vec3
  rotY?: number
  collide: true
  walkable: boolean
}

/** What `VenueColliders` offers (setGroup + commit). */
export interface ColliderPort {
  setGroup(key: string, boxes: readonly ColliderBox[] | null): void
  commit(): void
}

export const ID_PATTERN = /^[a-z0-9-]+(:[a-z0-9-]+)*(#\d+)?$/
