/**
 * The Tern in the world (owner 2026-12-08: "place it in the world"; his calls, all to the Recommended options: "Berthed
 * at a dock", "Draft rev 47", "Placed only"). H1 step 4 ahead of step 3: the yacht waits at a dock, where the Sunjammer
 * race (step 5) will hand him the key. It is drawn, not flown: piloting stays in the Forge yard (`src/forge`), and the
 * dock wiring in `Ship.ts` waits on L77 (`docs/plans/station-docking-contract.md` §Waits on L77).
 *
 * Mated: its starboard iris (`discR`) on the collar's port, the Tern heeled 12.15° (the iris's lean) so the two faces
 * meet square. Boarding through it is the key's work (inventory I1+I2, owner 2026-12-08).
 * It rides the station frame: every view that draws the exterior in station metres adds it beside the exterior.
 */
import { worldPause } from '@/universe/pause'
import { Quaternion, Vector3, type Object3D, type Texture } from 'three'
import type { EntityDef } from '@/entities/types'
import { PoseClock, assetFromModule } from '@/entities/asset'
import { pose as posePlacement, type PoseSet } from '@/entities/pose'
import { assetMaterials, mountAsset, type Paint } from '@/entities/mountAsset'
import { stationDockingContract, type DockPort } from '@/universe/dockingContract'
import type { CarriedFrame } from '@/universe/frames'
import type { UniverseFrames } from '@/universe/station'
import { TERN_RAMPS, rampsDown, stowedRamps } from '@/vehicles/ternRamps'
import { TERN_FOLDED, TERN_FOLD_SET } from '@/vehicles/tern'
import { PALETTE } from '@/render/palette'
import { PASSAGE } from './passages'

type V3 = [number, number, number]
type Quat = [number, number, number, number]

/**
 * Where it waits: dock 3, on the −z spoke the spawn room's dock door leads down (`stationShape.ts` SPOKES), so the
 * first collar he walks to has the yacht outside it. Mated, not standing off (owner 2026-12-08: "the iris should
 * connect to dock"): `gapM` 0.29 m, the lens face to the collar face, inside the contract's 0.3 m contact. Measured
 * (`berthClearance.ts`, `ternBerth.test.ts`): there the lens sits on the collar's port disc (0.2 m proud of the face) and
 * every other part of both clears by 0.2 m or more; the boards are stowed (`ternRamps.ts`), and the target cross's post
 * and the status lamps were cut back to make the room (`TARGET_POST_M`, `LAMP_PROUD_M`).
 */
export const TERN_BERTH = { port: 'dock-3', gapM: 0.29 } as const

/**
 * The Tern's dock marker, def metres: the outer face of the starboard iris disc, and its normal (`yachtTernDraft.ts` part
 * `discR`, a cylinder turned −1.782928 rad about z: its face leans 12.15° down off +x, the flank's tumblehome). Around
 * the iris the flank is flat and level with it (measured 2026-12-08: 0.00 m from r 2.5 to 5 m off the disc centre).
 */
const LENS_N: V3 = [Math.sin(1.782928), Math.cos(1.782928), 0]
/** Half the lens's 0.16 m thickness: the marker sits on its outer face, the surface that mates. */
const LENS_HALF = 0.08
export const TERN_DOCK_MARKER: { position: V3; outward: V3 } = {
  position: [2.7899 + LENS_N[0] * LENS_HALF, 4.745 + LENS_N[1] * LENS_HALF, 5],
  outward: LENS_N,
}

/** The port the berth names. */
export function berthPort(portId: string = TERN_BERTH.port): DockPort {
  const port = stationDockingContract().ports.find((p) => p.id === portId)
  if (!port) throw new Error(`ternBerth: no port ${portId}`)
  return port
}

/**
 * The Tern's pose in the station frame: rolled about its keel (z) so the iris's normal is level, then yawed so that
 * normal points down the port's axis into the collar (owner 2026-12-08: "the iris should connect to dock"), and the
 * marker on the axis `gapM` out from the collar face. The roll is the iris's lean, 12.15°: a mated yacht heels toward
 * the station.
 */
export function ternBerthPose(
  port: DockPort = berthPort(),
  gapM: number = TERN_BERTH.gapM,
  marker: { position: V3; outward: V3 } = TERN_DOCK_MARKER,
  liftM: number = ternSillLift(port, gapM, marker),
): { position: V3; quaternion: Quat } {
  const [ax, , az] = port.marker.axis
  const [nx, ny] = marker.outward
  const roll = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -Math.atan2(ny, nx)) // the normal onto +x
  // R_y(φ)·(1,0,0) = (cos φ, 0, −sin φ) = −axis
  const yaw = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.atan2(az, -ax))
  const q = yaw.multiply(roll)
  const m = new Vector3(...marker.position).applyQuaternion(q)
  const p = port.marker.position
  const target = new Vector3(p[0], p[1], p[2]).addScaledVector(new Vector3(...(port.marker.axis as V3)), gapM)
  target.y += liftM
  return { position: target.sub(m).toArray() as V3, quaternion: [q.x, q.y, q.z, q.w] }
}

/**
 * This Tern's paint (owner 2026-12-08: "also can we paint instance? say purple" → "instance of tern I meant, outside
 * hull"): the shell's outer faces purple (`yacht.coat.purple`, [proposal shade]). The shell is the hull panels (`p<n>_…`), the stern cap and
 * the deckhouse (rev 47: y 1.23 … 9.16, z −32 … 16; its axis at mid-height, 4 m in from each end). Inside, the decks,
 * the masts and every other part keep the palette's.
 */
export const TERN_PAINT: Paint = { colour: PALETTE['yacht.coat.purple'], parts: (p) => /^p\d+_/.test(p.name) || p.name === 'sternCap' || p.name === 'house', axisY: 5.2, z0: -28, z1: 12 }

/**
 * The starboard iris door's sill, def metres (`YACHT_TERN_DRAFT_DOORS` `discR`: centre y 3.5, 3 m high): the Tern's
 * deck at its door. Kept here so the berth needs no load of the draft's chunk; a test holds it to the draft.
 */
export const TERN_SILL: V3 = [2.4718, 2, 5]

/**
 * How far the Tern rides up the collar so its door sill meets the dock floor (owner 2026-12-08: "ship doesnt care of
 * its position as long as connectors fit together"): its deck is 2.745 m under the iris centre, the dock floor 1 m
 * under the collar's axis. The faces stay flush; the iris sits that far above the collar's centre.
 */
export function ternSillLift(port: DockPort = berthPort(), gapM: number = TERN_BERTH.gapM, marker: { position: V3; outward: V3 } = TERN_DOCK_MARKER): number {
  const pose = ternBerthPose(port, gapM, marker, 0)
  const sill = new Vector3(...TERN_SILL).applyQuaternion(new Quaternion(...pose.quaternion)).add(new Vector3(...pose.position))
  return PASSAGE.floorY - sill.y
}

/** The sill in the station frame at the berth: where the bridge from the collar's floor lands. */
export function ternSillAt(pose = ternBerthPose()): V3 {
  return new Vector3(...TERN_SILL).applyQuaternion(new Quaternion(...pose.quaternion)).add(new Vector3(...pose.position)).toArray() as V3
}

export interface TernBerthMount {
  /** Resolves once the draft is loaded and the yacht is in `parent` (or the mount was disposed first). */
  readonly ready: Promise<void>
  /** The starboard iris (the one on the collar): 0 shut … 1 open; held until the draft loads. */
  setIris(open: number): void
  /** The other doors (inner slides), by name: 0 shut … 1 open; the iris keeps `setIris`'s value. */
  setInnerDoors(openOf: (door: string) => number): void
  /** Raise or fold the sails (the console's `sailButton` cue, its `sails` set); returns the target pose. */
  toggleSails(now?: number): string | undefined
  /** The sails' pose, or the change in progress (the speed class reads it, `vehicles/tern.ts`). */
  sails(now?: number): { pose: string } | { from: string; to: string; t: number }
  /** Each frame: the posed parts follow the clock (`clock`: another mount's, to mirror it; default its own). */
  framePoses(now?: number, clock?: PoseClock): void
  /** Its pose clock (the sails), for a mirror to share. */
  readonly clock: PoseClock
  /** Writes where it is (station metres) into its node on the frame tree. */
  writeNode(node: CarriedFrame): void
  /** Takes its place from its node on the frame tree (a mirror: the orbit view's copy). */
  followNode(node: CarriedFrame): void
  /** PLAN S4 H4.4: the landing boards down (shown) only when grounded (`rampsDown`); stowed (hidden) otherwise. */
  setGrounded(grounded: boolean): void
  /** Whether the boards are down now. */
  readonly boardsDown: boolean
  /**
   * The sails' parts as posed now (`at` / `rot` per part, `pose()`), for the spars' walk boxes (`ternSparBoxes`), and a
   * key that changes when they move; undefined before `ready`.
   */
  sparPose(now?: number): { key: string; placement: ReadonlyMap<string, { at: readonly number[]; rot: readonly number[] }> } | undefined
  /** After `ready`: the draft's LOD0 def and its doors (for the walk colliders, `ternWalk.ts`). */
  readonly loaded: { def: EntityDef; doors: readonly { name: string; center: readonly number[] }[]; group: Object3D } | undefined
  dispose(): void
}

/**
 * Loads rev 47 (its own chunk), mounts it through `mountAsset` on the caller's toon ramp, and places it berthed in
 * `parent`, which must be in station-local metres. Doors stay shut, sails folded: the def pose.
 */
export function mountTernBerth(parent: Object3D, ramp: Texture): TernBerthMount {
  let disposed = false
  let free = () => {}
  let iris = 0
  let inner: (door: string) => number = () => 0
  let apply = () => {}
  let loaded: TernBerthMount['loaded']
  const clock = new PoseClock()
  let sailSet: PoseSet | undefined
  let poses: (now: number, c: PoseClock) => void = () => {}
  let group: Object3D | undefined
  let boards: Object3D | undefined
  let grounded = false
  const ready = import('@/entities/defs/yachtTernDraft').then((mod) => {
    if (disposed) return
    const asset = assetFromModule('YACHT_TERN_DRAFT', mod as unknown as Record<string, unknown>)
    const mats = assetMaterials(ramp)
    // in space the landing boards are stowed (owner 2026-12-08: "only down when yacht state is grounded")
    const mounted = mountAsset(asset, { material: mats.material, omit: stowedRamps(false), paint: TERN_PAINT })
    const { position, quaternion } = ternBerthPose()
    mounted.group.name = 'tern-berth'
    mounted.group.position.set(...position)
    mounted.group.quaternion.set(...quaternion)
    parent.add(mounted.group)
    apply = () => mounted.setDoors((d) => (d === 'discR' ? iris : inner(d)))
    apply()
    loaded = { def: asset.lods[0]!, doors: asset.doors ?? [], group: mounted.group }
    sailSet = asset.poses?.find((p) => p.name === TERN_FOLD_SET)
    poses = (now, c) => mounted.applyPoses(c, now)
    group = mounted.group
    // the boards as their own small mount under her (her draw bakes parts together, so they cannot be hidden in it)
    const ramps = mountAsset(asset, { material: mats.material, omit: (p) => !TERN_RAMPS.includes(p.name), paint: TERN_PAINT, live: false })
    ramps.group.name = 'tern-boards'
    ramps.group.visible = rampsDown(grounded)
    mounted.group.add(ramps.group)
    boards = ramps.group
    free = () => {
      mounted.group.removeFromParent()
      ramps.dispose()
      mounted.dispose()
      mats.dispose()
    }
  })
  return {
    ready,
    setIris(open) {
      if (open === iris) return
      iris = open
      apply()
    },
    setInnerDoors(openOf) {
      inner = openOf
      apply()
    },
    get loaded() {
      return loaded
    },
    toggleSails(now = worldPause.now()) {
      return sailSet ? clock.toggle(sailSet, now) : undefined
    },
    sails(now = worldPause.now()) {
      return sailSet ? clock.state(sailSet, now) : { pose: TERN_FOLDED }
    },
    sparPose(now = worldPause.now()) {
      if (!sailSet || !loaded) return undefined
      const st = clock.state(sailSet, now)
      const [from, to, t] = 'pose' in st ? [st.pose, st.pose, 1] : [st.from, st.to, st.t]
      return { key: `${from}>${to}@${t.toFixed(3)}`, placement: posePlacement(sailSet, loaded.def.parts, from, to, t) }
    },
    framePoses(now = worldPause.now(), c = clock) { // the world clock: the sails stand while paused
      poses(now, c)
    },
    clock,
    writeNode(node) {
      if (!group) return
      node.local.position.copy(group.position)
      node.local.quaternion.copy(group.quaternion)
    },
    setGrounded(g) {
      grounded = g
      if (boards) boards.visible = rampsDown(g)
    },
    get boardsDown() {
      return !!boards?.visible
    },
    followNode(node) {
      if (!group) return
      group.position.copy(node.local.position)
      group.quaternion.copy(node.local.quaternion)
    },
    dispose() {
      disposed = true
      free()
    },
  }
}

/** The Tern's node on the world's frame tree: a carried frame under the station (owner 2026-12-08: "Yes, frame tree"). */
export const TERN_NODE_ID = 'tern'

/** The Tern's node: where she is, her pose clock, and (H4.4) her landed state and height over the ground for the views. */
export interface TernNode {
  frame: CarriedFrame
  clock?: PoseClock
  grounded?: boolean
  /** Her height over the ground, m, while the helm flies her over it; unset otherwise (H4.4 cue 3, the orbit view). */
  height?: () => number
}

const nodes = new WeakMap<UniverseFrames, TernNode>()

/**
 * The Tern's node in `frames` (the world's tree, `SystemLayer.frames`), under the station `stationId`: made on first
 * ask; starts at the berth. The station's live Tern writes it each step and lends its pose clock (`clock`); the orbit
 * view's copy follows it, so every view draws the one Tern where she is.
 */
export function ternNode(frames: UniverseFrames, stationId: string): TernNode {
  let n = nodes.get(frames)
  if (!n) {
    const frame = frames.carry(TERN_NODE_ID, stationId)
    const pose = ternBerthPose()
    frame.local.position.set(...pose.position)
    frame.local.quaternion.set(...pose.quaternion)
    n = { frame }
    nodes.set(frames, n)
  }
  return n
}

