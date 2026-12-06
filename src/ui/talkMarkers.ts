/**
 * Talk markers (owner 2026-12-03: "highlight characters that have anything to say vs none"): an amber speech bubble
 * over each person with a dialog waiting for him; people with nothing to say carry none. The scene chooses who
 * (`markedPeople`, `src/episodes/interact.ts`); this draws them. Without a DOM (tests) it draws nothing.
 * Dialogue pass (2026-12-05): a small marker at a fixed size on screen, hidden right at the camera (`screenSprite.ts`).
 */
import { CanvasTexture, Group, SRGBColorSpace, Sprite, SpriteMaterial, type Texture, type Vector3 } from 'three'
import type { NpcPawn } from '@/station/npc/NpcPawn'
import { hideNear, screenScale } from '@/characters/screenSprite'

/** The marker's height, share of the view (the old 0.34 m bubble was ~4 % at 4 m and the whole screen at 0.2 m). */
export const MARKER_SHARE = 0.022

export class TalkMarkers {
  readonly group = new Group()
  private readonly sprites: Sprite[] = []
  private material?: SpriteMaterial

  /** `texture`: the marker's picture (tests; default a drawn bubble, needs a DOM). */
  constructor(private readonly opts: { texture?: () => Texture } = {}) {
    this.group.name = 'talk-markers'
  }

  /**
   * `pawns`: the people to mark now; `points`: places to mark (a live prompt point's marker spot); the rest of the pool
   * hides. `camera`: the camera's position (a marker at it is hidden).
   */
  update(pawns: readonly NpcPawn[], points: readonly (readonly [number, number, number])[] = [], camera?: Vector3): void {
    const m = this.opts.texture || typeof document !== 'undefined' ? this.mat() : undefined
    const list = m ? pawns : []
    const spots = m ? points : []
    const sprite = (i: number): Sprite => {
      let s = this.sprites[i]
      if (!s) {
        s = this.sprites[i] = new Sprite(m)
        s.name = 'npc:talk-marker'
        s.renderOrder = 11
        s.frustumCulled = false // a few sprites; the culling sphere ignores the screen-size scale
        s.scale.set(screenScale(MARKER_SHARE) * (128 / 104), screenScale(MARKER_SHARE), 1)
        this.group.add(s)
      }
      return s
    }
    spots.forEach((q, j) => {
      const s = sprite(list.length + j)
      s.position.set(q[0], q[1], q[2])
      s.visible = true
      hideNear(s, camera)
    })
    list.forEach((p, i) => {
      const s = sprite(i)
      const w = p.walker
      // Above the name tag (2.15 × height): readable from across the hall.
      s.position.set(w.position.x, w.position.y - w.footOffset + 2.15 * p.look.height + 0.3, w.position.z)
      s.visible = true
      hideNear(s, camera)
    })
    for (let i = list.length + spots.length; i < this.sprites.length; i++) this.sprites[i].visible = false
  }

  private mat(): SpriteMaterial {
    if (this.material) return this.material
    return (this.material = new SpriteMaterial({ map: this.opts.texture?.() ?? drawBubble(), depthWrite: false, sizeAttenuation: false }))
  }

  dispose(): void {
    this.material?.map?.dispose()
    this.material?.dispose()
    this.material = undefined
    this.sprites.length = 0
    this.group.clear()
  }
}

/** The amber speech bubble (needs a DOM canvas). */
function drawBubble(): Texture {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 104
  const g = c.getContext('2d')!
  g.fillStyle = '#f59e0b'
  g.strokeStyle = 'rgba(9,9,11,.85)'
  g.lineWidth = 6
  g.beginPath()
  g.roundRect(8, 8, 112, 70, 22)
  g.moveTo(52, 76)
  g.lineTo(64, 98)
  g.lineTo(76, 76)
  g.closePath()
  g.fill()
  g.stroke()
  g.fillStyle = '#09090b'
  for (const x of [40, 64, 88]) {
    g.beginPath()
    g.arc(x, 43, 7, 0, Math.PI * 2)
    g.fill()
  }
  const map = new CanvasTexture(c)
  map.colorSpace = SRGBColorSpace
  return map
}
