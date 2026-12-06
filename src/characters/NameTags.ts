/**
 * Name tags close up: the nearest people within `TAG_RANGE` of him show `entry.name ?? entry.title`.
 * A few sprites are re-used; one texture per distinct label. Without a DOM (tests) it draws nothing.
 * Dialogue pass (2026-12-05): drawn at a fixed size on screen and hidden right at the camera (`screenSprite.ts`).
 */
import { CanvasTexture, Group, SRGBColorSpace, Sprite, SpriteMaterial, type Texture, type Vector3 } from 'three'
import type { NpcPawn } from '@/station/npc/NpcPawn'
import { hideNear, screenScale } from './screenSprite'

/** A tag's height, share of the view (the old 0.275 m tag was ~7 % at 3 m and the whole screen at 0.2 m). */
export const TAG_SHARE = 0.034

export const TAG_RANGE = 4
const MAX_TAGS = 4

export const tagLabel = (p: Pick<NpcPawn, 'cast'>): string => p.cast.name ?? p.cast.title

/** The `max` nearest pawns within `range` of `at` (same deck: within 2 m of height). */
export function nearest<T extends { walker: { position: { x: number; y: number; z: number } } }>(pawns: readonly T[], at: { x: number; y: number; z: number }, range = TAG_RANGE, max = MAX_TAGS): T[] {
  const d2 = (p: T) => (p.walker.position.x - at.x) ** 2 + (p.walker.position.z - at.z) ** 2
  return pawns
    .filter((p) => Math.abs(p.walker.position.y - at.y) < 2 && d2(p) <= range * range)
    .sort((a, b) => d2(a) - d2(b))
    .slice(0, max)
}

export class NameTags {
  readonly group = new Group()
  private readonly sprites: Sprite[] = []
  private readonly materials = new Map<string, SpriteMaterial>()

  /** `texture`: a label's picture (tests; default a drawn tag, needs a DOM). */
  constructor(private readonly opts: { texture?: (label: string) => Texture } = {}) {}

  /** `viewer`: his position (who gets a tag); `camera`: the camera's (a tag at it is hidden). */
  update(pawns: readonly NpcPawn[], viewer?: Vector3, camera?: Vector3): void {
    const near = viewer && (this.opts.texture || typeof document !== 'undefined') ? nearest(pawns, viewer) : []
    near.forEach((p, i) => {
      const material = this.material(tagLabel(p))
      let sprite = this.sprites[i]
      if (!sprite) {
        sprite = this.sprites[i] = new Sprite(material)
        sprite.name = 'npc:tag'
        sprite.renderOrder = 10
        sprite.frustumCulled = false // a few sprites; the culling sphere ignores the screen-size scale
        this.group.add(sprite)
      }
      sprite.material = material
      sprite.scale.set(screenScale(TAG_SHARE) * 4, screenScale(TAG_SHARE), 1)
      const w = p.walker
      sprite.position.set(w.position.x, w.position.y - w.footOffset + 2.15 * p.look.height, w.position.z)
      sprite.visible = true
      hideNear(sprite, camera)
    })
    for (let i = near.length; i < this.sprites.length; i++) this.sprites[i].visible = false
  }

  private material(label: string): SpriteMaterial {
    let m = this.materials.get(label)
    if (m) return m
    if (this.opts.texture) return this.materials.set(label, (m = new SpriteMaterial({ map: this.opts.texture(label), depthWrite: false, sizeAttenuation: false }))), m
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 64
    const g = canvas.getContext('2d')!
    g.font = '600 28px system-ui, sans-serif'
    const w = Math.min(256, g.measureText(label).width + 28)
    g.fillStyle = 'rgba(9, 9, 11, 0.72)'
    g.beginPath()
    g.roundRect((256 - w) / 2, 10, w, 44, 10)
    g.fill()
    g.fillStyle = '#f4f4f5'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(label, 128, 33, 232)
    const map = new CanvasTexture(canvas)
    map.colorSpace = SRGBColorSpace
    m = new SpriteMaterial({ map, depthWrite: false, sizeAttenuation: false })
    this.materials.set(label, m)
    return m
  }

  dispose(): void {
    for (const m of this.materials.values()) {
      m.map?.dispose()
      m.dispose()
    }
    this.materials.clear()
    this.sprites.length = 0
    this.group.clear()
  }
}
