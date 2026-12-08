/**
 * L69b/L72 (2026-12-06): the mast fingers fold between rev 41 (raised) and rev 42 (folded flat along the hull) as a
 * declared pose set. Known negatives first: plain interpolation of `at` opens the knuckle mid-fold, and a pose set
 * whose rest pose is not the def's is refused.
 */
import { readFileSync } from 'node:fs'
import { Euler, Matrix4, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { pose, poseProblems, segmentEnd, type PoseSet, type PosedPart, type V3 } from './pose'

const rev = (n: number) => (JSON.parse(readFileSync(`docs/forge-drafts/yacht-draft-rev${n}.json`, 'utf-8')) as { parts: PosedPart[] }).parts
const R41 = rev(41) // raised
const R42 = rev(42) // folded flat along the hull (L72)
const FINGERS = ['mastFinger0', 'mastFinger1', 'mastFingerLo0', 'mastFingerLo1']
const entries = FINGERS.flatMap((f) => [{ part: `${f}_0` }, { part: `${f}_1`, parent: `${f}_0` }])
const rotsOf = (parts: PosedPart[]) => entries.map((e) => [...(parts.find((p) => p.name === e.part)!.rot ?? [0, 0, 0])] as V3)
const SAILS: PoseSet = { name: 'sails', seconds: 2, parts: entries, poses: { raised: rotsOf(R41), folded: rotsOf(R42) } }
const at42 = (n: string) => R42.find((p) => p.name === n)!.at

describe('declared poses (L69b, L72)', () => {
  it('segmentEnd is three\'s Euler XYZ applied to (0, L, 0)', () => {
    for (const r of [[0.3, -1.2, 2.1], [-0.349066, 0, 0], [3.84, 0.2, -0.7]] as V3[]) {
      const v = new Vector3(0, 7, 0).applyMatrix4(new Matrix4().makeRotationFromEuler(new Euler(...r, 'XYZ'))).add(new Vector3(1, 2, 3))
      const e = segmentEnd([1, 2, 3], r, 7)
      expect(e[0]).toBeCloseTo(v.x, 9)
      expect(e[1]).toBeCloseTo(v.y, 9)
      expect(e[2]).toBeCloseTo(v.z, 9)
    }
  })

  it('known negative: a rest pose off the def, or a tip off its parent, is refused; rev 41 itself is well formed', () => {
    expect(poseProblems(SAILS, R41)).toEqual([])
    const moved = R41.map((p) => (p.name === 'mastFinger0_1' ? { ...p, at: [p.at[0]!, p.at[1]! + 0.5, p.at[2]!] } : p))
    expect(poseProblems(SAILS, moved).join()).toMatch(/not at 'mastFinger0_0''s end/)
    expect(poseProblems({ ...SAILS, poses: { folded: SAILS.poses.folded!, raised: SAILS.poses.raised! } }, R41).join()).toMatch(/rot is not pose 'folded'/)
  })

  it('known negative: interpolating at linearly opens the knuckle mid-fold by metres', () => {
    const a = R41.find((p) => p.name === 'mastFinger0_1')!.at
    const b = at42('mastFinger0_1')
    const naive = [0, 1, 2].map((k) => (a[k]! + b[k]!) / 2)
    const mid = pose(SAILS, R41, 'raised', 'folded', 0.5)
    const base = mid.get('mastFinger0_0')!
    const end = segmentEnd(base.at, base.rot, 34)
    expect(Math.hypot(...naive.map((v, k) => v - end[k]!))).toBeGreaterThan(1)
  })

  it('raised → folded lands on rev 42 exactly, tips on their bases all the way, and back', () => {
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const m = pose(SAILS, R41, 'raised', 'folded', t)
      for (const f of FINGERS) {
        const base = m.get(`${f}_0`)!
        const len = R41.find((p) => p.name === `${f}_0`)!.size[1]!
        const end = segmentEnd(base.at, base.rot, len)
        m.get(`${f}_1`)!.at.forEach((v, k) => expect(v).toBeCloseTo(end[k]!, 9))
      }
    }
    const done = pose(SAILS, R41, 'raised', 'folded', 1)
    for (const e of entries) done.get(e.part)!.at.forEach((v, k) => expect(v).toBeCloseTo(at42(e.part)[k]!, 3))
    const back = pose(SAILS, R41, 'folded', 'raised', 1)
    for (const e of entries) back.get(e.part)!.at.forEach((v, k) => expect(v).toBeCloseTo(R41.find((p) => p.name === e.part)!.at[k]!, 3))
  })
})

describe('rev 46 sails set (L79/L80 regression)', () => {
  const d = JSON.parse(readFileSync('docs/forge-drafts/yacht-draft-rev46.json', 'utf-8')) as { parts: PosedPart[]; poses: PoseSet[] }
  const set = d.poses.find((s) => s.name === 'sails')!
  it('the emitted 12-part set passes poseProblems against its own def, folded first', () => {
    expect(set.parts.length).toBe(12)
    expect(Object.keys(set.poses)[0]).toBe('folded')
    expect(poseProblems(set, d.parts)).toEqual([])
  })
  it('known negative: the same set with one raised rotation nudged is refused', () => {
    const bad: PoseSet = { ...set, poses: { ...set.poses, folded: set.poses.folded.map((r, i) => (i === 1 ? ([r[0] + 0.1, r[1], r[2]] as V3) : r)) } }
    expect(poseProblems(bad, d.parts).length).toBeGreaterThan(0)
  })
})
