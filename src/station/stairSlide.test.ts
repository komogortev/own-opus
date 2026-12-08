/**
 * Owner 2026-12-07: "navigating stair up character gets stuck at time especially sprinting". Isolated on the
 * station's public flights: sliding up a flight along its side (heading 10–20° into the balustrade) stalled him for
 * 3–5 s mid-flight, walking or sprinting. Cause: `KccWalker.limitSlope` lets a climb against steep contacts (a step
 * edge reports ≈ 54°, the sloped balustrade ≈ 77°) rise only `maxStepUp` in total until a move with no steep contact;
 * along the rail every move has one, so after ≈ 0.35 m of rise the uphill part was cut. Fix: a move whose ground
 * straight below the capsule is walkable (a tread) is on stairs, not a slope, and resets the allowance.
 * Negative control: a 55° slope still cannot be climbed.
 */
import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { TREAD_REACH, WALKER_PROFILE } from '@/player/KccWalker'
import { StationPhysics } from './StationPhysics'
import { StationWalker } from './StationWalker'
import { CONNECTIONS, SECTOR_BOXES, deckFloorY, type SectorBox } from './sectorLayout'

const DT = 1 / 60

/** Hold forward along `dir` for `secs`: the longest stall (no progress ⟂ up) below `topY`, and the feet at the end. */
function push(w: StationWalker, dir: Vector3, secs: number, boost: number, topY: number) {
  w.placeAt({ x: w.position.x, y: w.feetY, z: w.position.z }, dir)
  let still = 0
  let worst = 0
  const last = w.position.clone()
  for (let t = 0; t < secs; t += DT) {
    w.step(DT, { forward: 1, right: 0, jump: false, boost })
    const moved = Math.hypot(w.position.x - last.x, w.position.z - last.z)
    last.copy(w.position)
    if (moved < 0.1 * DT * w.walkSpeed && w.feetY < topY - 0.1) worst = Math.max(worst, (still += DT))
    else still = 0
  }
  return { worstStall: worst, feet: w.feetY }
}

describe('stairs: sliding up a flight along its balustrade (owner 2026-12-07)', () => {
  it('walking or sprinting at 10–20° into either side of the public flights, he never stalls mid-flight', async () => {
    const ph = await StationPhysics.create(SECTOR_BOXES)
    const stalls: string[] = []
    for (const id of ['stairs 1→2 east', 'stairs 1→2 west']) {
      const c = CONNECTIONS.find((k) => k.id === id)!
      const y = deckFloorY(c.deck)
      const cx = (c.x0 + c.x1) / 2
      for (const deg of [-20, -10, 10, 20])
        for (const off of [-1, 0, 1])
          for (const boost of [1, 2.5]) {
            const a = (deg * Math.PI) / 180
            const w = new StationWalker(ph, SECTOR_BOXES)
            w.stopOnRelease = true
            w.placeAt({ x: cx + off - Math.sin(a) * 4, y: y + 0.05, z: c.z0 - 4 * Math.cos(a) })
            const r = push(w, new Vector3(Math.sin(a), 0, Math.cos(a)), 6, boost, y + 6)
            if (r.worstStall > 0.25) stalls.push(`${id} ${deg}° off ${off} boost ${boost}: ${r.worstStall.toFixed(2)} s at feet ${r.feet.toFixed(2)}`)
            w.dispose()
          }
    }
    ph.dispose()
    expect(stalls).toEqual([])
  }, 120_000)

  it('negative control: a 55° slope is still not climbable (the limit holds off stairs)', async () => {
    const th = (55 * Math.PI) / 180
    const L = 6
    const boxes: SectorBox[] = [
      { kind: 'floor', center: [0, -0.25, 0], half: [10, 0.25, 10], collide: true, walkable: true },
      // a slab rising toward +z at 55°, its top face through (0, 0, 2)
      { kind: 'ramp', center: [0, (L / 2) * Math.sin(th) - 0.25 * Math.cos(th), 2 + (L / 2) * Math.cos(th) + 0.25 * Math.sin(th)], half: [2, 0.25, L / 2], rotX: -th, collide: true, walkable: true },
    ]
    const ph = await StationPhysics.create(boxes)
    for (const boost of [1, 2.5]) {
      const w = new StationWalker(ph, boxes)
      w.stopOnRelease = true
      w.placeAt({ x: 0, y: 0, z: 0 })
      const r = push(w, new Vector3(0, 0, 1), 4, boost, 10)
      // before the fix 0.37 / 0.38 m, after 0.44 / 0.42 m: one step's allowance plus one tread reach at the foot, no climb
      expect(r.feet, `boost ${boost}`).toBeLessThan(WALKER_PROFILE.maxStepUp! + TREAD_REACH + 0.01)
      w.dispose()
    }
    ph.dispose()
  }, 60_000)
})
