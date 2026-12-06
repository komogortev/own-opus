/**
 * World markers near the camera (dialogue pass 2026-12-05; INBOX `c7e2a913` item 1: "name tags and '…' markers of a
 * person at or behind the camera fill the screen"). Measured as three draws a sprite: its share of the view's height.
 */
import { PerspectiveCamera, Texture, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { NameTags } from '@/characters/NameTags'
import { screenShare } from '@/characters/screenSprite'
import type { NpcPawn } from '@/station/npc/NpcPawn'
import { TalkMarkers } from './talkMarkers'

const person = (x: number, y: number, z: number) =>
  ({ walker: { position: new Vector3(x, y + 0.9, z), footOffset: 0.9 }, look: { height: 0.8 }, cast: { title: 'Guard' } }) as unknown as NpcPawn

/** The camera at eye height looking along +z; `headAt`: the person's marker this far in front of the lens, m. */
function scene(headAt: number) {
  const cam = new PerspectiveCamera(65, 16 / 9, 0.05, 400)
  cam.position.set(0, 1.9, 0)
  cam.lookAt(0, 1.9, 10)
  cam.updateMatrixWorld()
  return { cam, p: person(0, 1.9 - 2.15 * 0.8 - 0.3, headAt) }
}

describe('world markers at a fixed size on screen', () => {
  for (const d of [0.3, 1.2, 3, 12]) {
    it(`the talk marker of a person ${d} m from the camera stays a small marker (≤ 5 % of the view)`, () => {
      const { cam, p } = scene(d)
      const m = new TalkMarkers({ texture: () => new Texture() })
      m.update([p], [], cam.position)
      const s = m.group.children[0] as import('three').Sprite
      expect(screenShare(s, cam)).toBeLessThanOrEqual(0.05)
      if (d >= 1.2) expect(s.visible).toBe(true) // still marked where he can see it
    })
    it(`the name tag of a person ${d} m from the camera stays small (≤ 6 % of the view)`, () => {
      const { cam, p } = scene(d)
      const tags = new NameTags({ texture: () => new Texture() })
      tags.update([p], new Vector3(0, p.walker.position.y, 0), cam.position)
      const s = tags.group.children[0] as import('three').Sprite | undefined // beyond TAG_RANGE: no tag at all
      expect(s ? screenShare(s, cam) : 0).toBeLessThanOrEqual(0.06)
    })
  }
})
