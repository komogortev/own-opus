/**
 * The cassette player in the world (SCENARIO §3, §4b; EPISODES §4i). ONE device (owner 2026-12-02): it stands on a
 * side table in his quarters (`room-nw-a`, the volume with `device` staging), and the concert carries the same
 * instance onto the stage plinth. Moving never clones: `CassetteDevice` owns a single `Object3D` and only sets its
 * position; `deviceProblems` checks that a scene holds exactly that one.
 *
 * Shape `[proposal]`: primitive geometry only (a boxy body, a cassette window with two reels, two speaker grilles,
 * a handle, keys on top). No imported assets.
 */
import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshToonMaterial, type Object3D, type Texture } from 'three'
import { deckFloorY, type SectorBox } from '@/station/sectorLayout'
import { QUARTERS_TABLE, QUARTERS_TABLE_AT } from '@/station/quarters'
import { STAGE_PLINTH } from '@/station/venueDressings'
import type { DirectorEvents } from '@/station/venueDirector'
import { paint } from '@/render/palette'
import { detailGrade } from '@/station/rooms/grade'

export type DevicePlace = 'quarters' | 'stage'
export const DEVICE_NAME = 'device:cassette'

/** The quarters' side table (room 201): the box lives in the station layer (`station/quarters.ts`, scene detail grade slice 2). */
const Y2 = deckFloorY(2)
export { QUARTERS_TABLE }
const TABLE = QUARTERS_TABLE_AT

/** Where the player stands (its base, station-local m) and which way its front faces (yaw, rad). */
export const DEVICE_PLACES: Readonly<Record<DevicePlace, { volume: string; at: [number, number, number]; yaw: number }>> = {
  quarters: { volume: 'room-nw-a', at: [TABLE.x, Y2 + TABLE.h, TABLE.z], yaw: 0 }, // front (local −z) faces south, into the room
  stage: { volume: 'atrium-hall', at: [STAGE_PLINTH.x, STAGE_PLINTH.top, STAGE_PLINTH.z], yaw: 0 }, // front faces south, to the audience
}

/** A boombox-style cassette player from primitives, ~0.62 × 0.34 × 0.18 m, base at y = 0, front towards −z. */
export function buildCassetteMesh(gradient: Texture): Group {
  const g = new Group()
  g.name = DEVICE_NAME
  const mats: MeshToonMaterial[] = []
  const mat = (color: number) => {
    const m = new MeshToonMaterial({ color, gradientMap: gradient })
    mats.push(m)
    return m
  }
  const box = (color: number, w: number, h: number, d: number, x: number, y: number, z: number) => {
    const m = new Mesh(new BoxGeometry(w, h, d), mat(color))
    m.position.set(x, y, z)
    g.add(m)
    return m
  }
  const disc = (color: number, r: number, depth: number, x: number, y: number, z: number) => {
    const m = new Mesh(new CylinderGeometry(r, r, depth, 20), mat(color))
    m.rotation.x = Math.PI / 2 // axis along z: the face looks forward
    m.position.set(x, y, z)
    g.add(m)
    return m
  }
  const W = 0.62
  const H = 0.34
  const D = 0.18
  box(paint('cassette.body'), W, H, D, 0, H / 2, 0) // body
  const front = -D / 2 - 0.004
  disc(paint('cassette.grille'), 0.085, 0.01, -0.2, H / 2, front) // speaker grille L
  disc(paint('cassette.grille'), 0.085, 0.01, 0.2, H / 2, front) // speaker grille R
  disc(paint('cassette.cone'), 0.03, 0.014, -0.2, H / 2, front - 0.002) // speaker cone L
  disc(paint('cassette.cone'), 0.03, 0.014, 0.2, H / 2, front - 0.002) // speaker cone R
  box(paint('cassette.window'), 0.2, 0.11, 0.01, 0, H / 2 + 0.02, front) // cassette window
  const reels = [disc(paint('cassette.reel'), 0.022, 0.012, -0.045, H / 2 + 0.02, front - 0.004), disc(paint('cassette.reel'), 0.022, 0.012, 0.045, H / 2 + 0.02, front - 0.004)]
  reels.forEach((r) => (r.name = 'reel'))
  box(paint('cassette.label'), 0.2, 0.025, 0.012, 0, H / 2 - 0.055, front) // cassette label strip
  for (let i = 0; i < 4; i++) box(paint('cassette.key'), 0.035, 0.018, 0.05, -0.08 + i * 0.05, H + 0.009, -0.03) // transport keys
  box(paint('cassette.handle'), 0.4, 0.025, 0.025, 0, H + 0.09, 0.03) // handle bar
  box(paint('cassette.handle'), 0.025, 0.09, 0.025, -0.19, H + 0.045, 0.03) // handle post L
  box(paint('cassette.handle'), 0.025, 0.09, 0.025, 0.19, H + 0.045, 0.03) // handle post R
  g.userData.dispose = () => {
    g.traverse((o) => (o as Mesh).geometry?.dispose())
    for (const m of mats) m.dispose()
  }
  return g
}

/**
 * The quarters' side table as a drawn box (its collider goes in the venue colliders, key `device:quarters-table`).
 * Drawn only at the prototype grade: at the base grade the room dresser draws a table over it (`station/rooms/his.ts`).
 */
export function buildQuartersTable(gradient: Texture): Mesh {
  const [w, h, d] = QUARTERS_TABLE.half.map((x) => x * 2)
  const m = new Mesh(new BoxGeometry(w, h, d), new MeshToonMaterial({ color: QUARTERS_TABLE.color, gradientMap: gradient }))
  m.position.set(...QUARTERS_TABLE.center)
  m.name = 'quarters:device-table'
  m.visible = detailGrade() === 'prototype'
  return m
}

/** The one device: a single Object3D that moves between places. */
export class CassetteDevice {
  place: DevicePlace = 'quarters'
  readonly moves: DevicePlace[] = []

  constructor(readonly object: Object3D) {
    this.object.name = DEVICE_NAME
    this.moveTo('quarters')
  }

  moveTo(place: DevicePlace): void {
    const p = DEVICE_PLACES[place]
    this.object.position.set(...p.at)
    this.object.rotation.set(0, p.yaw, 0)
    this.object.updateMatrixWorld()
    if (this.place !== place) this.moves.push(place)
    this.place = place
  }

  /** Horizontal + vertical distance from a point (station-local m) to the device. */
  distanceTo(x: number, y: number, z: number): number {
    const o = this.object.position
    return Math.hypot(x - o.x, y - o.y, z - o.z)
  }

  /** Spins the reels while the tape runs (render-loop motion, no clip). */
  spin(dt: number, playing: boolean): void {
    if (!playing) return
    this.object.traverse((o) => {
      if (o.name === 'reel') o.rotation.y += dt * 6
    })
  }
}

/**
 * The one-device invariant on a scene graph: exactly one object named `DEVICE_NAME`, it is `device.object`, and it
 * stands where `device.place` says. Returns the problems (empty = holds).
 */
export function deviceProblems(root: Object3D, device: CassetteDevice): string[] {
  const found: Object3D[] = []
  root.traverse((o) => {
    if (o.name === DEVICE_NAME) found.push(o)
  })
  const out: string[] = []
  if (found.length !== 1) out.push(`${found.length} cassette players in the scene (want 1)`)
  if (!found.includes(device.object)) out.push('the scene does not hold the device instance')
  const want = DEVICE_PLACES[device.place].at
  const p = device.object.position
  if (Math.hypot(p.x - want[0], p.y - want[1], p.z - want[2]) > 1e-6) out.push(`device at (${p.x}, ${p.y}, ${p.z}), not at ${device.place}`)
  return out
}

/** What the device does when the director moves the story (wired in the Station scene). */
export interface DeviceDeck {
  playFromTop(): Promise<void> | void
  stop(): Promise<void> | void
}

/**
 * Director → device: `concert_started` carries the player to the stage and plays the opus from the top (the concert
 * IS the playback, SCENARIO §3); any other episode start puts it back in the quarters (stopping it if it was on
 * stage). The narrative's outcome rules are not touched: the engine resolves on the same `concert_started`.
 */
export function followDirector(
  bus: { on<K extends keyof DirectorEvents>(type: K, fn: (p: DirectorEvents[K]) => void): () => void },
  device: CassetteDevice,
  deck: DeviceDeck,
  /** false: the concert waits for him to start the tape (owner 2026-12-02: a button plays it). */
  opts: { autoplay?: boolean } = {},
): () => void {
  const autoplay = opts.autoplay ?? true
  const offs = [
    bus.on('concert_started', () => {
      device.moveTo('stage')
      if (autoplay) void deck.playFromTop()
    }),
    bus.on('episode_started', (p) => {
      if (p.episode === 'Concert') return
      if (device.place === 'stage') void deck.stop()
      device.moveTo('quarters')
    }),
  ]
  return () => offs.forEach((f) => f())
}
