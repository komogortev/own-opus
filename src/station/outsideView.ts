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
import { AmbientLight, DirectionalLight, PerspectiveCamera, Scene, type Texture, type Vector3, type WebGLRenderer } from 'three'
import { EntityWorld, createPalette } from '@/entities'
import { exteriorDefs, exteriorPlacements } from '@/entities/defs/stationExterior'
import { EXTERIOR_RAMP_STEPS, PALETTE, createToonRamp, paint } from '@/render/palette'
import { EXTERIOR_LOOK } from '@/render/propLook'
import { PASSAGE } from './passages'

export const OUTSIDE_NEAR = 1
export const OUTSIDE_FAR = 2500

/** The exterior placements this pass draws: all of the exterior but the deck strips' glass (the decks fill those). */
export const outsidePlacements = () => exteriorPlacements('outside').filter((p) => p.set === 'outside')

/**
 * The exterior's defs for this pass: the ring modules without their window slot and its lit dashes, which stand just
 * outside the rooms' window glass and would blank it from inside (the rooms' own glass band is the window here).
 */
export const outsideDefs = () =>
  exteriorDefs().map((d) => (d.def === 'ext.ring.segment' ? { ...d, parts: d.parts.filter((p) => !/^(slot|dash)/.test(p.name)) } : d))

/** Whether the outside pass draws for an eye at station-local (x, z): out in the passages, past the hull. */
export const outsideVisibleAt = (x: number, z: number) => Math.hypot(x, z) > PASSAGE.hull

export class OutsideView {
  readonly scene = new Scene()
  readonly camera = new PerspectiveCamera(65, 1, OUTSIDE_NEAR, OUTSIDE_FAR)
  readonly world: EntityWorld
  private readonly ramp: Texture
  private readonly key: DirectionalLight

  constructor() {
    this.ramp = createToonRamp(EXTERIOR_RAMP_STEPS)
    this.world = new EntityWorld({ scene: this.scene, palette: createPalette({ slots: PALETTE, ramp: this.ramp }), defs: outsideDefs(), look: EXTERIOR_LOOK })
    this.world.build(outsidePlacements())
    // The star's key and a dim fill, as the exterior scene lights the hull (`scenes/StationExterior.ts`).
    this.key = new DirectionalLight(paint('tmpl.ext.light.key'), 2.4)
    this.scene.add(this.key, this.key.target, new AmbientLight(paint('tmpl.ext.light.sky'), 0.35))
  }

  /** Draws the wings from `eye` (the interior camera, station-local), lit from `sunLocal` (unit, toward the star). */
  render(renderer: WebGLRenderer, eye: PerspectiveCamera, sunLocal: Vector3): boolean {
    if (!outsideVisibleAt(eye.position.x, eye.position.z)) return false
    const c = this.camera
    c.position.copy(eye.position)
    c.quaternion.copy(eye.quaternion)
    if (c.fov !== eye.fov || c.aspect !== eye.aspect || c.zoom !== eye.zoom) {
      c.fov = eye.fov
      c.aspect = eye.aspect
      c.zoom = eye.zoom
      c.updateProjectionMatrix()
    }
    if (eye.view) c.setViewOffset(eye.view.fullWidth, eye.view.fullHeight, eye.view.offsetX, eye.view.offsetY, eye.view.width, eye.view.height)
    else if (c.view) c.clearViewOffset()
    c.updateMatrixWorld()
    this.key.position.copy(eye.position).addScaledVector(sunLocal, 1000)
    this.key.target.position.copy(eye.position)
    this.key.target.updateMatrixWorld()
    renderer.clearDepth()
    renderer.render(this.scene, c)
    return true
  }

  dispose(): void {
    this.world.dispose()
    this.ramp.dispose()
  }
}
