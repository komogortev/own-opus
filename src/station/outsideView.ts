/**
 * The outside pass (owner 2026-12-07: "draw the exterior so the bays see the wings", then "perhaps what I want actually
 * is X-ray along with glass to see through"): the station's exterior (core, ring, spokes, docks, the solar mounts and
 * their wings; not the deck strips' glass) in station-local metres, drawn from his eye between the window pass and the
 * interior, so the passages' see-through skin (`passages.ts` `SKIN`) shows the structure he walks in. Its shells are
 * one-sided: from inside a ring module or a tube their faces turn away and he sees through them. Why a pass of its own: the system pass hides the
 * station's own hull from inside (`insideHidden`) and its near plane is 20 m, and the interior camera's far plane is 400 m
 * while a wing runs 825.6 m out; here near 1 m, far 2.5 km.
 *
 * Drawn only while he is out in the passages (past the hull's apothem): the decks' windows and their draw-call budgets
 * stay as they were.
 */
import { AmbientLight, Box3, DirectionalLight, PerspectiveCamera, Scene, Sphere, type Texture, type Vector3, type WebGLRenderer } from 'three'
import { EntityWorld, createPalette } from '@/entities'
import { exteriorDefs, exteriorPlacements } from '@/entities/defs/stationExterior'
import { EXTERIOR_RAMP_STEPS, PALETTE, createToonRamp, paint } from '@/render/palette'
import { EXTERIOR_LOOK } from '@/render/propLook'
import { PASSAGE } from './passages'
import { mountTernBerth, type TernBerthMount } from './ternBerth'

export const OUTSIDE_NEAR = 1
export const OUTSIDE_FAR = 2500
/**
 * From the Tern's helm far out (owner 2026-12-12: "station got consumed by earth when i left the dock"): the far plane
 * reaches the whole station from the eye, and the near plane grows with it (the same far / near, the same depth
 * precision), held at most this far out so she is never cut: the chase camera stays ≥ 131 m behind her [proposal].
 */
export const OUTSIDE_NEAR_MAX = 30

/** Dock 3's port plate in its own set, so it opens with the collar's hatch (owner 2026-12-08: "Yes, both"). */
export const PORT3_SET = 'outside:port-3'
const PORT3_DEF = 'ext.dock.3.port'
const isPort3 = (name: string) => name === 'APort'

/** The exterior placements this pass draws: all of the exterior but the deck strips' glass (the decks fill those). */
export const outsidePlacements = () => {
  const all = exteriorPlacements('outside').filter((p) => p.set === 'outside')
  const dock3 = all.find((p) => p.def === 'ext.dock.3')!
  return [...all, { ...dock3, id: "ext-dock-port#3", def: PORT3_DEF, set: PORT3_SET }]
}

/**
 * The exterior's defs for this pass: the ring modules without their window slot and its mullions, which stand just
 * outside the rooms' window glass and would blank it from inside (the rooms' own glass band is the window here).
 */
export const outsideDefs = () => {
  const defs = exteriorDefs().map((d) => (d.def === 'ext.ring.segment' ? { ...d, parts: d.parts.filter((p) => !/^(slot|mullion)/.test(p.name)) } : d))
  const dock3 = defs.find((d) => d.def === 'ext.dock.3')!
  return [
    ...defs.map((d) => (d === dock3 ? { ...d, parts: d.parts.filter((p) => !isPort3(p.name)) } : d)),
    { ...dock3, def: PORT3_DEF, parts: dock3.parts.filter((p) => isPort3(p.name)), anchors: {} },
  ]
}

/** Whether the outside pass draws for an eye at station-local (x, z): out in the passages, past the hull. */
export const outsideVisibleAt = (x: number, z: number) => Math.hypot(x, z) > PASSAGE.hull

/** The close pass's near and far planes, m (PLAN S4 H4.5): her hull and him on foot beside her [proposal]. */
export const CLOSE_NEAR = 0.05
export const CLOSE_FAR = 3_000

/**
 * PLAN S4 H4.5: the Tern drawn in a pass of her own, after the station, with a near plane for a body on foot beside her
 * (the main pass's near grows with the distance to the station: up to 30 m, which would cut her hull away round a chase
 * camera 4 m from him). `extras` puts what must share her depth (his body) into the pass's scene and returns its undo.
 */
export interface ClosePass {
  extras?: (scene: Scene) => () => void
}

export class OutsideView {
  /** Set while he walks beside the landed Tern (H4.5); null otherwise. */
  close: ClosePass | null = null
  private readonly closeScene = new Scene()
  private readonly closeCam = new PerspectiveCamera(65, 1, CLOSE_NEAR, CLOSE_FAR)
  private readonly closeKey: DirectionalLight
  readonly scene = new Scene()
  readonly camera = new PerspectiveCamera(65, 1, OUTSIDE_NEAR, OUTSIDE_FAR)
  readonly world: EntityWorld
  /** The Tern berthed at dock 3 (owner 2026-12-08: "place it in the world"), seen through the passages' skin. */
  readonly tern: TernBerthMount
  private readonly ramp: Texture
  private readonly key: DirectionalLight
  /** The station's parts as one sphere, station metres (the Tern left out): what the far plane must reach. */
  readonly station: Sphere

  constructor() {
    this.ramp = createToonRamp(EXTERIOR_RAMP_STEPS)
    this.world = new EntityWorld({ scene: this.scene, palette: createPalette({ slots: PALETTE, ramp: this.ramp }), defs: outsideDefs(), look: EXTERIOR_LOOK })
    this.world.build(outsidePlacements())
    this.station = new Box3().setFromObject(this.scene).getBoundingSphere(new Sphere()) // before the Tern joins
    this.tern = mountTernBerth(this.scene, this.ramp)
    // The star's key and a dim fill, as the exterior scene lights the hull (`scenes/StationExterior.ts`).
    this.key = new DirectionalLight(paint('tmpl.ext.light.key'), 2.4)
    this.scene.add(this.key, this.key.target, new AmbientLight(paint('tmpl.ext.light.sky'), 0.35))
    this.closeKey = new DirectionalLight(paint('tmpl.ext.light.key'), 2.4)
    this.closeScene.add(this.closeKey, this.closeKey.target, new AmbientLight(paint('tmpl.ext.light.sky'), 0.35))
  }

  /** Draws the wings from `eye` (the interior camera, station-local), lit from `sunLocal` (unit, toward the star). */
  render(renderer: WebGLRenderer, eye: PerspectiveCamera, sunLocal: Vector3): boolean {
    if (!outsideVisibleAt(eye.position.x, eye.position.z)) return false
    const c = this.camera
    c.position.copy(eye.position)
    c.quaternion.copy(eye.quaternion)
    const reach = eye.position.distanceTo(this.station.center) + this.station.radius
    const far = Math.max(OUTSIDE_FAR, reach * 1.01)
    const near = Math.min(OUTSIDE_NEAR_MAX, (OUTSIDE_NEAR * far) / OUTSIDE_FAR)
    if (c.fov !== eye.fov || c.aspect !== eye.aspect || c.zoom !== eye.zoom || c.far !== far || c.near !== near) {
      c.fov = eye.fov
      c.aspect = eye.aspect
      c.zoom = eye.zoom
      c.far = far
      c.near = near
      c.updateProjectionMatrix()
    }
    if (eye.view) c.setViewOffset(eye.view.fullWidth, eye.view.fullHeight, eye.view.offsetX, eye.view.offsetY, eye.view.width, eye.view.height)
    else if (c.view) c.clearViewOffset()
    c.updateMatrixWorld()
    this.key.position.copy(eye.position).addScaledVector(sunLocal, 1000)
    this.key.target.position.copy(eye.position)
    this.key.target.updateMatrixWorld()
    renderer.clearDepth()
    const tern = this.close ? this.tern.loaded?.group : undefined
    if (!tern) {
      renderer.render(this.scene, c)
      return true
    }
    tern.visible = false
    renderer.render(this.scene, c)
    tern.visible = true
    // the close pass: her (moved into its scene for the draw) and his body, one depth buffer, a near plane for on foot
    const cc = this.closeCam
    cc.position.copy(c.position)
    cc.quaternion.copy(c.quaternion)
    if (cc.fov !== c.fov || cc.aspect !== c.aspect || cc.zoom !== c.zoom) {
      cc.fov = c.fov
      cc.aspect = c.aspect
      cc.zoom = c.zoom
      cc.updateProjectionMatrix()
    }
    if (c.view) cc.setViewOffset(c.view.fullWidth, c.view.fullHeight, c.view.offsetX, c.view.offsetY, c.view.width, c.view.height)
    else if (cc.view) cc.clearViewOffset()
    cc.updateMatrixWorld()
    this.closeKey.position.copy(this.key.position)
    this.closeKey.target.position.copy(this.key.target.position)
    this.closeKey.target.updateMatrixWorld()
    const parent = tern.parent
    this.closeScene.add(tern)
    const undo = this.close!.extras?.(this.closeScene)
    renderer.clearDepth()
    renderer.render(this.closeScene, cc)
    undo?.()
    parent?.add(tern)
    return true
  }

  /** Dock 3's port plate: drawn while its hatch is shut, gone once the hatch is open at all (the leaves are behind it). */
  setPort3Open(open: boolean): void {
    if (open === this.port3Open) return
    this.port3Open = open
    this.world.show(PORT3_SET, !open)
  }
  private port3Open = false

  dispose(): void {
    this.tern.dispose()
    this.world.dispose()
    this.ramp.dispose()
  }
}
