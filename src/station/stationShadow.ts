/**
 * The station's key light and hard shadow (slice asset-t2, fidelity ladder T2: `docs/research/fidelity-ladder.md`).
 *
 * Why a key of its own and not the sun: the sun light (`StationLayer`) points at the star, so in the station frame it
 * swings with the orbit and at times comes from below a deck; a shadow from it would sweep across rooms and, with
 * floors as casters, black out whole decks. The key is the interior's daylight: a fixed direction in the station
 * frame, steep and slightly raked, so a form's shadow falls next to it on the floor and grounds it.
 *
 * Contract (agent-conduct R8):
 * - `new StationShadow(scene, opts)` adds the key light (and its target) to `scene`. Its colour is a palette slot (P1).
 *   It scales the hemisphere and ambient lights already in `scene` by `opts.fill` (`dispose` restores them). With
 *   `tie` (the sun), `follow` sets the key to `opts.intensity × tie / tie-at-construction`: an episode mood that dims
 *   the sun (the Concert's house lights, `render/episodeMood.ts`) dims the key with it.
 * - `prepare(renderer)` turns the renderer's shadow map on (`PCFShadowMap`: a hard edge one texel wide; the one-tap
 *   `BasicShadowMap` stair-stepped every slanted edge at 2 cm texels, gallery check 2026-12-03). Call it before the
 *   first render; it is idempotent.
 * - `follow(feet)` centres the shadow box on the player's feet, snapped to whole shadow texels in the light's frame (no
 *   shimmer as he walks). The box spans `opts.half` m each side. Its near plane sits just under the slab over his deck
 *   (`feetY` picks the deck), at most `opts.above` m over him, so the next deck is never in it; casters taller than
 *   that are clipped at the near plane.
 * - `classify(root)` walks `root` once per call and sets `castShadow` / `receiveShadow` by the rule below on objects it
 *   has not seen (a batch that `EntityWorld` grows replaces its mesh, so this runs every frame; a seen object costs a
 *   set lookup). Rule, by name: entity batches (`entities:*`) and venue dressings (`venue:dressing:*`) cast and
 *   receive unless transparent; station floors,
 *   steps, ramps and rails receive; walls, frames and the station's own props receive and cast; everything else (roof,
 *   hull, glass, gates, pavilions, the backdrop) neither. `addCaster(obj)` marks a subtree to cast and receive
 *   (figure, crowd); later children of a marked subtree are picked up by `classify`.
 * - `dispose()` removes the light and frees its shadow map. The renderer's `shadowMap.enabled` stays as set (the
 *   station owns its renderer).
 */
import { PCFShadowMap, DirectionalLight, Matrix4, Vector3, type Object3D, type Scene, type WebGLRenderer } from 'three'
import { paint } from '@/render/palette'
import { SECTOR, deckAt, deckFloorY } from './sectorLayout'

export interface StationShadowOptions {
  /** Direction toward the light, station frame (normalized here). */
  toLight: [number, number, number]
  intensity: number
  /**
   * Scale on the scene's fill (its hemisphere and ambient lights, found at construction): the key takes that share,
   * so the shadow reads (a shadow only removes the key's light) and the frame stays about as bright.
   */
  fill: number
  /** Shadow map size, texels (square). */
  mapSize: number
  /** Half-extent of the shadow box round the player, m. */
  half: number
  /**
   * Most height of the shadow camera's near plane over the walker's position, m. `follow` lowers it to just under the
   * slab over his deck: above that, the next deck's walls would shade the ceiling, since the slab does not cast
   * (station check 2026-12-03: bands on the ceiling, and again on the raised Concert stage).
   */
  above: number
  /** How far under his feet the box reaches, m (the floor he stands on, a step down). */
  below: number
  /** Depth bias, in the shadow camera's depth units. */
  bias: number
  normalBias: number
}

export const STATION_SHADOW: StationShadowOptions = {
  toLight: [0.5, 1, -0.6],
  intensity: 1.3,
  fill: 0.65,
  mapSize: 2048,
  half: 18,
  above: 5,
  below: 3,
  bias: -0.0005,
  normalBias: 0.02,
}

type Role = 'both' | 'receive' | 'none'

/** Station box kinds (`station:<kind>` meshes) and what they do in the shadow. */
const STATION_KIND: Record<string, Role> = {
  floor: 'receive',
  step: 'receive',
  ramp: 'receive',
  wall: 'both',
  // the atrium rails stand at the slab edge and shade its underside (Concert stage check 2026-12-03): receive only
  rail: 'receive',
  frame: 'both',
  prop: 'both',
}

/** The set the room dresser puts its small props in (`rooms/mount.ts`); kept here as a literal so this module stays free of the dresser. */
export const SMALL_PROP_SET = 'rooms-small'

export function shadowRole(obj: Object3D): Role {
  const name = obj.name
  if (name.startsWith('entities:')) {
    const m = (obj as Object3D & { material?: { transparent?: boolean } }).material
    if (m?.transparent) return 'none'
    // The rooms' small props (mugs, papers, instruments) receive but cast nothing: their shadow would be a speck, and
    // each caster batch costs a call in the shadow pass (scene detail grade plan §6).
    return name.startsWith(`entities:${SMALL_PROP_SET}|`) ? 'receive' : 'both'
  }
  if (name.startsWith('station:')) return STATION_KIND[name.slice(8)] ?? 'none'
  if (name.startsWith('venue:dressing:')) {
    const m = (obj as Object3D & { material?: { transparent?: boolean } }).material
    return m?.transparent ? 'none' : 'both'
  }
  return 'none'
}

export class StationShadow {
  readonly key: DirectionalLight
  private readonly dir: Vector3
  private readonly seen = new WeakSet<Object3D>()
  private readonly casters = new Set<Object3D>()
  /** The fill lights it dimmed, with their intensity before. */
  private readonly fills: [{ intensity: number }, number][] = []
  private readonly basis = new Matrix4()
  private readonly basisInv = new Matrix4()
  private readonly p = new Vector3()
  private above: number
  private readonly tieBase: number

  constructor(
    private readonly scene: Scene,
    private readonly o: StationShadowOptions = STATION_SHADOW,
    /** A light whose intensity the key follows in proportion (the sun: the Concert's moods dim it). */
    private readonly tie?: { intensity: number },
  ) {
    this.tieBase = tie?.intensity ?? 0
    this.dir = new Vector3(...o.toLight).normalize()
    const key = new DirectionalLight(paint('look.key'), o.intensity)
    key.name = 'station:key'
    key.castShadow = true
    key.shadow.mapSize.set(o.mapSize, o.mapSize)
    key.shadow.bias = o.bias
    key.shadow.normalBias = o.normalBias
    const cam = key.shadow.camera
    cam.left = cam.bottom = -o.half
    cam.right = cam.top = o.half
    // the light sits `above / dir.y` along the ray from the feet: its height over them is `above`
    cam.near = 0
    this.above = o.above
    cam.far = (o.above + o.below) / this.dir.y
    cam.updateProjectionMatrix()
    this.key = key
    for (const c of scene.children) {
      const l = c as Object3D & { isHemisphereLight?: boolean; isAmbientLight?: boolean; intensity?: number }
      if (l.isHemisphereLight || l.isAmbientLight) {
        this.fills.push([l as never, l.intensity!])
        l.intensity! *= o.fill
      }
    }
    scene.add(key, key.target)
    // the light's frame: z toward the light, x/y across (for texel snapping)
    const up = Math.abs(this.dir.y) > 0.99 ? new Vector3(0, 0, 1) : new Vector3(0, 1, 0)
    const x = new Vector3().crossVectors(up, this.dir).normalize()
    const y = new Vector3().crossVectors(this.dir, x)
    this.basis.makeBasis(x, y, this.dir)
    this.basisInv.copy(this.basis).invert()
  }

  prepare(renderer: WebGLRenderer): void {
    if (renderer.shadowMap.enabled && renderer.shadowMap.type === PCFShadowMap) return
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = PCFShadowMap
  }

  follow(feet: Vector3, feetY = feet.y): void {
    if (this.tie && this.tieBase > 0) this.key.intensity = (this.o.intensity * this.tie.intensity) / this.tieBase
    // the near plane just under the slab over his deck (a stage or a step raises him, not the slab)
    const ceiling = deckFloorY(deckAt(feetY) + 1) - SECTOR.slab
    const above = Math.max(1, Math.min(this.o.above, ceiling - 0.05 - feet.y))
    if (above !== this.above) {
      this.above = above
      const cam = this.key.shadow.camera
      cam.far = (above + this.o.below) / this.dir.y
      cam.updateProjectionMatrix()
    }
    const texel = (2 * this.o.half) / this.o.mapSize
    // snap the feet, in the light's frame, to whole texels across the light (depth is left free)
    this.p.copy(feet).applyMatrix4(this.basisInv)
    this.p.x = Math.round(this.p.x / texel) * texel
    this.p.y = Math.round(this.p.y / texel) * texel
    this.p.applyMatrix4(this.basis)
    this.key.target.position.copy(this.p)
    this.key.position.copy(this.p).addScaledVector(this.dir, this.above / this.dir.y)
    this.key.target.updateMatrixWorld()
    this.key.updateMatrixWorld()
  }

  addCaster(obj: Object3D): void {
    this.casters.add(obj)
    obj.traverse((c) => {
      c.castShadow = c.receiveShadow = true
      this.seen.add(c)
    })
  }

  classify(root: Object3D = this.scene): void {
    root.traverse((c) => {
      if (this.seen.has(c)) return
      this.seen.add(c)
      // lights keep their own flag (the key is `station:key`: the name rule would switch its shadow off)
      if ((c as Object3D & { isLight?: boolean }).isLight) return
      let role = shadowRole(c)
      for (let a = c.parent; a && role === 'none'; a = a.parent) if (this.casters.has(a)) role = 'both'
      c.castShadow = role === 'both'
      c.receiveShadow = role !== 'none'
    })
  }

  dispose(): void {
    for (const [l, i] of this.fills) l.intensity = i
    this.scene.remove(this.key, this.key.target)
    this.key.shadow.dispose()
    this.key.dispose()
  }
}
