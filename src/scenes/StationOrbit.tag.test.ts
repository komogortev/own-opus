/**
 * PLAN S4 H4.4 height cue 3: the orbit view tags the Tern with her height only while the helm flies her over a ground (a
 * height source) and she is off the berth.
 * KNOWN POSITIVES: with no height source, and at the berth with one, there is no tag.
 */
import { describe, expect, it } from 'vitest'
import { UniverseFrames } from '@/universe/station'
import { TOY } from '@/universe/profiles'
import { ternBerthPose, ternNode } from '@/station/ternBerth'
import { TERN_TAG_OFF_BERTH_M, ternTagText } from './StationOrbit'

describe('H4.4 orbit view height tag', () => {
  it('the orbit view tags the Tern with her height only while she is flown off the berth', () => {
    const frames = new UniverseFrames(TOY.planets, TOY.station)
    const node = ternNode(frames, TOY.station.id)
    // KNOWN POSITIVE: no height source (no one flies her over a ground): no tag, wherever she is
    node.frame.local.position.set(0, -3_000, 0)
    expect(ternTagText(node)).toBeNull()
    node.height = () => 1_234
    expect(ternTagText(node)).toBe('Tern · Height 1.2 km over the ground')
    node.grounded = true
    expect(ternTagText(node)).toBe('Tern · Landed')
    node.grounded = false
    // KNOWN POSITIVE: at the berth (within the tag's reach of it): no tag
    const b = ternBerthPose().position
    node.frame.local.position.set(b[0], b[1] + TERN_TAG_OFF_BERTH_M * 0.5, b[2])
    expect(ternTagText(node)).toBeNull()
    node.frame.local.position.set(b[0], b[1] + TERN_TAG_OFF_BERTH_M * 1.5, b[2])
    expect(ternTagText(node)).not.toBeNull()
  })
})
