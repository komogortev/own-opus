/**
 * The Tern on the world's frame tree (owner 2026-12-08: "Yes, frame tree"): a carried frame under the station that
 * the station's live Tern writes and the orbit view's copy follows, sails included. Known positives first: before it
 * follows, the copy stands at the berth while the live Tern is away; on its own clock its sails stay folded.
 */
import { describe, expect, it } from 'vitest'
import { Group, Quaternion, Vector3 } from 'three'
import { createToonRamp } from '@/render/palette'
import { STATION_A, UniverseFrames } from '@/universe/station'
import { makePose, worldPose } from '@/universe/frames'
import { mountTernBerth, ternBerthPose, ternNode, TERN_NODE_ID } from './ternBerth'

const frames = () => new UniverseFrames([], STATION_A)

describe('the Tern node on the frame tree', () => {
  it('hangs under the station, starts at the berth, and is the same node on a second ask', () => {
    const f = frames()
    const n = ternNode(f, STATION_A.id)
    expect(n.frame.parent).toBe(f.station)
    expect(n.frame.local.position.toArray()).toEqual(ternBerthPose().position)
    expect(ternNode(f, STATION_A.id)).toBe(n)
    expect(ternNode(frames(), STATION_A.id)).not.toBe(n) // a world of its own, a node of its own
  })

  it("her world pose is the station's, carried out by her local pose", () => {
    const f = frames()
    const n = ternNode(f, STATION_A.id)
    n.frame.local.position.set(10, 20, 30)
    n.frame.local.quaternion.setFromAxisAngle(new Vector3(0, 1, 0), 0.3)
    const t = 1234
    const st = worldPose(f.station!, t, makePose())
    const want = new Vector3(10, 20, 30).applyQuaternion(st.quaternion).add(st.position)
    const got = f.pose(TERN_NODE_ID, t)
    expect(got.position.distanceTo(want)).toBeLessThan(1e-6 * Math.max(1, want.length()))
    expect(got.quaternion.angleTo(st.quaternion.clone().multiply(n.frame.local.quaternion))).toBeLessThan(1e-6)
  })

  it("the orbit view's copy goes where the live Tern is, and shows her sails", async () => {
    const ramp = createToonRamp()
    const live = mountTernBerth(new Group(), ramp)
    const copy = mountTernBerth(new Group(), ramp)
    await Promise.all([live.ready, copy.ready])
    const node = ternNode(frames(), STATION_A.id)
    node.clock = live.clock
    const lg = live.loaded!.group
    const cg = copy.loaded!.group
    // she flies off
    lg.position.add(new Vector3(0, 0, -500))
    lg.quaternion.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.7))
    live.writeNode(node.frame)
    expect(cg.position.distanceTo(lg.position)).toBeGreaterThan(400) // KNOWN POSITIVE: the copy still at the berth
    copy.followNode(node.frame)
    expect(cg.position.distanceTo(lg.position)).toBeLessThan(1e-9)
    expect(cg.quaternion.angleTo(lg.quaternion)).toBeLessThan(1e-6)
    // her sails: raised on the live Tern's clock
    const snap = () => {
      const out: number[] = []
      cg.updateMatrixWorld(true)
      cg.traverse((o) => out.push(...o.matrixWorld.elements))
      return out
    }
    copy.framePoses(0)
    const folded = snap()
    live.toggleSails(0)
    const later = 60_000
    copy.framePoses(later) // its own clock
    expect(snap()).toEqual(folded) // KNOWN POSITIVE: on its own clock she stays folded
    copy.framePoses(later, node.clock)
    expect(snap()).not.toEqual(folded)
    expect(live.sails(later)).toEqual({ pose: 'raised' })
    live.dispose()
    copy.dispose()
    ramp.dispose()
  })
})
