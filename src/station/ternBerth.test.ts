/**
 * The Tern at dock 3 (owner 2026-12-08: "place it in the world"; then "the iris should connect to dock its landing board
 * is only down when yacht state is grounded"; "the post is shorter"). Known positives first: an unrolled or nearer pose
 * overlaps the collar; main's 1.4 m post and 0.3 m lamps stood in the flank's way.
 */
import { describe, expect, it } from 'vitest'
import { Euler, Quaternion, Vector3 } from 'three'
import { YACHT_TERN_DRAFT } from '@/entities/defs/yachtTernDraft'
import { LAMP_PROUD_M, TARGET_POST_M, exteriorDefs, exteriorPlacements } from '@/entities/defs/stationExterior'
import { stationDockingContract } from '@/universe/dockingContract'
import { TERN_BERTH, TERN_DOCK_MARKER, TERN_SILL, berthPort, ternBerthPose, ternSillAt, ternSillLift } from './ternBerth'
import { PASSAGE } from './passages'
import { YACHT_TERN_DRAFT_DOORS } from '@/entities/defs/yachtTernDraft'
import { heightClear } from './berthClearance'
import { TERN_RAMPS, rampsDown, stowedRamps } from '@/vehicles/ternRamps'
import { OutsideView } from './outsideView'

const DRAFT = YACHT_TERN_DRAFT[0]!
const port = berthPort()
const axis = new Vector3(...port.marker.axis)
const face = new Vector3(...port.marker.position)
const inSpace = DRAFT.parts.filter((p) => !stowedRamps(false)(p))
const clear = (pose = ternBerthPose(), parts = inSpace) => heightClear(port, pose, parts, exteriorPlacements(), exteriorDefs())

describe('Tern berth: mated at dock 3', () => {
  it('the marker is the outer face of the starboard iris lens, along its 12.15° normal', () => {
    const disc = DRAFT.parts.find((p) => p.name === 'discR')!
    const n = new Vector3(0, 1, 0).applyEuler(new Euler(...(disc.rot as [number, number, number]), 'XYZ'))
    expect(new Vector3(...TERN_DOCK_MARKER.outward).distanceTo(n)).toBeLessThan(1e-9)
    const lensFace = new Vector3(...(disc.at as [number, number, number])).addScaledVector(n, disc.size[1] / 2)
    expect(new Vector3(...TERN_DOCK_MARKER.position).distanceTo(lensFace)).toBeLessThan(1e-9)
    expect((Math.acos(n.x) * 180) / Math.PI).toBeCloseTo(12.15, 1)
  })

  it('the sill the berth uses is the draft’s starboard iris door’s', () => {
    const d = YACHT_TERN_DRAFT_DOORS.find((x) => x.name === 'discR')!
    expect(TERN_SILL).toEqual([d.center[0], d.center[1]! - d.height / 2, d.center[2]])
  })

  it('touches dock 3: the lens face inside the contract’s contact gap', () => {
    expect(TERN_BERTH.port).toBe('dock-3')
    expect(port.marker.axis[2]).toBeCloseTo(-1, 9)
    expect(TERN_BERTH.gapM).toBeLessThanOrEqual(stationDockingContract().contactM)
    expect(TERN_BERTH.gapM).toBeGreaterThan(0)
  })

  it('its iris faces the collar square on the axis; the yacht heels by the iris’s lean', () => {
    const facing = (pose: ReturnType<typeof ternBerthPose>) => {
      const q = new Quaternion(...pose.quaternion)
      const m = new Vector3(...TERN_DOCK_MARKER.position).applyQuaternion(q).add(new Vector3(...pose.position))
      const out = new Vector3(...TERN_DOCK_MARKER.outward).applyQuaternion(q)
      return { gap: m.clone().sub(face).dot(axis), lateral: m.clone().sub(face).projectOnPlane(axis), into: out.dot(axis), q }
    }
    const f = facing(ternBerthPose())
    expect(f.gap).toBeCloseTo(TERN_BERTH.gapM, 9)
    // owner 2026-12-08: "ship doesnt care of its position as long as connectors fit together": lifted straight up
    // until its door sill meets the dock floor, the faces flush
    expect(f.lateral.x).toBeCloseTo(0, 9)
    expect(f.lateral.z).toBeCloseTo(0, 9)
    expect(f.lateral.y).toBeCloseTo(ternSillLift(), 9)
    expect(ternSillAt()[1]).toBeCloseTo(PASSAGE.floorY, 9)
    expect(ternSillLift()).toBeGreaterThan(1.5) // known positive: centred, the deck sat 1.75 m under the dock floor
    expect(ternBerthPose(port, TERN_BERTH.gapM, TERN_DOCK_MARKER, 0).position[1]).toBeCloseTo(ternBerthPose().position[1] - ternSillLift(), 9)
    expect(f.into).toBeCloseTo(-1, 9)
    // heeled about its keel (def z): the keel stays level, up tips by the lean
    expect(new Vector3(0, 0, 1).applyQuaternion(f.q).y).toBeCloseTo(0, 9)
    expect(new Vector3(0, 1, 0).applyQuaternion(f.q).y).toBeCloseTo(Math.cos((12.15 * Math.PI) / 180), 3)
    // KNOWN POSITIVE: unrolled, the lens points 12° off the axis
    const level = { ...ternBerthPose(), quaternion: [0, 0, 0, 1] as [number, number, number, number] }
    expect(Math.abs(facing(level).into)).toBeLessThan(0.99)
    for (const p of [1, 2, 4].map((k) => berthPort(`dock-${k}`))) {
      const q = new Quaternion(...ternBerthPose(p).quaternion)
      expect(new Vector3(...TERN_DOCK_MARKER.outward).applyQuaternion(q).dot(new Vector3(...p.marker.axis))).toBeCloseTo(-1, 9)
    }
  })

  it('the lens sits on the collar’s port; every other part clears by 0.15 m or more', () => {
    const touch = clear()
    expect(touch.where).toBe('ext-dock#3:APort')
    expect(touch.clear).toBeGreaterThanOrEqual(0)
    expect(touch.clear).toBeLessThan(0.05)
    const rest = clear(ternBerthPose(), inSpace.filter((p) => p.name !== 'discR'))
    expect(rest.clear).toBeGreaterThan(0.15)
    // KNOWN POSITIVES: 0.1 m nearer it overlaps; unrolled, its flank cuts the collar face
    expect(clear(ternBerthPose(port, TERN_BERTH.gapM - 0.1)).clear).toBeLessThan(0)
    const unrolled = { ...ternBerthPose(), quaternion: ternBerthPose(port, 0, { ...TERN_DOCK_MARKER, outward: [1, 0, 0] }).quaternion }
    expect(clear(unrolled).clear).toBeLessThan(0)
  })

  it('the target cross and the lamps were cut back to make that room (main: 1.4 m post, 0.3 m lamps)', () => {
    expect(TARGET_POST_M).toBeLessThanOrEqual(0.1)
    expect(LAMP_PROUD_M).toBeLessThanOrEqual(0.12)
    // KNOWN POSITIVE: main's standoffs put back (the bars and lamps moved out along the dock's local −z) cut the flank
    const flank = inSpace.filter((p) => p.name !== 'discR')
    const back = (re: RegExp, by: number) =>
      exteriorDefs().map((d) =>
        d.def !== 'ext.dock.3' ? d : { ...d, parts: d.parts.map((p) => (re.test(p.name) ? { ...p, at: [p.at[0], p.at[1], p.at[2] - by] as [number, number, number] } : p)) },
      )
    const old = (defs: ReturnType<typeof exteriorDefs>, parts = flank) => heightClear(port, ternBerthPose(), parts, exteriorPlacements(), defs).clear
    expect(old(back(/^ATargetBar/, 1.4 - TARGET_POST_M))).toBeLessThan(0)
    // the lamps sit under the lens's rim (r 2.94 m vs the lens's 3 m): it is the lens they met
    expect(old(back(/^ALamp/, 0.3 - LAMP_PROUD_M), inSpace)).toBeLessThan(0)
    expect(old(back(/^ALamp/, 0.3 - LAMP_PROUD_M))).toBeGreaterThan(0) // known negative: the flank alone clears them
  })
})

describe('Tern landing boards: down only when grounded', () => {
  it('rev 47 has the two boards, and only grounded keeps them', () => {
    for (const r of TERN_RAMPS) expect(DRAFT.parts.some((p) => p.name === r)).toBe(true)
    expect(rampsDown(true)).toBe(true)
    expect(rampsDown(false)).toBe(false)
    expect(DRAFT.parts.filter(stowedRamps(false)).map((p) => p.name).sort()).toEqual([...TERN_RAMPS].sort())
    expect(DRAFT.parts.filter(stowedRamps(true))).toEqual([])
  })

  it('KNOWN POSITIVE: with the boards down at the dock, rampR cuts through the collar', () => {
    expect(clear(ternBerthPose(), DRAFT.parts).clear).toBeLessThan(-1)
  })
})

describe('Tern in the outside pass', () => {
  it('carries it once the draft loads, boards stowed; gone on dispose', async () => {
    const view = new OutsideView()
    await view.tern.ready
    const g = view.scene.getObjectByName('tern-berth')
    expect(g).toBeDefined()
    expect(g!.position.toArray()).toEqual(ternBerthPose().position)
    // what is drawn: the boards are mounted (H4.4) but hidden while stowed, shown only when grounded
    const shown = () => {
      const names: string[] = []
      g!.traverseVisible((o) => names.push(...((o.userData.parts as string[] | undefined) ?? [])))
      return names
    }
    expect(shown()).toContain('discR')
    for (const r of TERN_RAMPS) expect(shown()).not.toContain(r)
    view.tern.setGrounded(true)
    for (const r of TERN_RAMPS) expect(shown()).toContain(r)
    expect(view.tern.boardsDown).toBe(true)
    view.tern.setGrounded(false)
    for (const r of TERN_RAMPS) expect(shown()).not.toContain(r)
    // the mated iris opens with the hatch: the lens's iris mesh changes; the port iris stays shut
    const iris = () => g!.getObjectByName('iris.discR') as unknown as { geometry: { uuid: string } }
    const shut = iris().geometry.uuid
    view.tern.setIris(1)
    expect(iris().geometry.uuid).not.toBe(shut)
    const port = (g!.getObjectByName('iris.discL') as unknown as { geometry: { uuid: string } }).geometry.uuid
    view.tern.setIris(0.5)
    expect((g!.getObjectByName('iris.discL') as unknown as { geometry: { uuid: string } }).geometry.uuid).toBe(port)
    view.dispose()
    expect(view.scene.getObjectByName('tern-berth')).toBeUndefined()
  })
})
