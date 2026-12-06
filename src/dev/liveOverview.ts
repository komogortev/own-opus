/**
 * Live overview (owner 2026-12-05, live layout mode; the view-layer model is Q101): `O` switches between third person
 * and an orbit view. It opens as a bird's-eye view on him and his room; drag orbits, the wheel zooms, right-drag pans.
 * Near, the orbit centres on him; zoomed out past `FAR_M` it centres on the station (`overviewFocus.ts`). The ceiling
 * stays on by default (owner 2026-12-05: "the ceiling on by default: the floors above and the cupola"); X cuts away
 * every deck above his while the overview is open. His keys still walk him.
 *
 * Dev only, and from outside: the layer's camera rig and render are wrapped on this instance (nothing in the game's
 * camera code changes); a transparent sheet over the canvas takes the mouse, so the canvas never asks for pointer lock.
 * While it is open the dialog camera does not run (E still talks; the shot eases in after `O`).
 */
import { Plane, Vector3, type Material, type Object3D, type WebGLRenderer } from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { StationLayer } from '@/station/StationLayer'
import { overviewFocus } from './overviewFocus'

export interface OverviewView {
  on: boolean
  pos: [number, number, number]
  target: [number, number, number]
}

const NO_CUT = 1e6
const SWEEP_S = 1

export class LiveOverview {
  on = false
  /** Cut away the decks above his (X); off by default. */
  cutAbove = false
  private readonly sheet: HTMLDivElement
  private readonly controls: OrbitControls
  /** Keeps y ≤ constant (three.js clips where the plane's distance is negative). */
  private readonly cut = new Plane(new Vector3(0, -1, 0), NO_CUT)
  private readonly desired = new Vector3()
  private sweepAcc = 0
  private readonly unpatch: () => void

  constructor(host: HTMLElement, private readonly layer: StationLayer) {
    const sheet = (this.sheet = document.createElement('div'))
    sheet.dataset.testid = 'live-overview'
    sheet.style.cssText = 'position:absolute;inset:0;z-index:5;display:none;cursor:grab;touch-action:none;'
    host.appendChild(sheet)
    const c = (this.controls = new OrbitControls(layer.camera, sheet))
    c.enabled = false
    c.enableDamping = true
    c.minDistance = 2
    c.maxDistance = 250 // + the deck's half-diagonal (≈ 106 m) stays inside the camera's far plane (400 m)
    const rig = layer.rig
    const update = rig.update
    let mount = update.call(rig, 0) // the frame does not read it; kept for the type
    rig.update = (dt: number) => (this.on ? (this.tick(dt), mount) : (mount = update.call(rig, dt)))
    const render = layer.render
    layer.render = (r: WebGLRenderer) => ((r.localClippingEnabled = true), render.call(layer, r))
    this.unpatch = () => {
      rig.update = update
      layer.render = render
    }
  }

  private feet(): [number, number, number] {
    const w = this.layer.walker
    return [w.position.x, w.feetY, w.position.z]
  }

  /** Opens the overview: `view` puts the camera back where it was before a rebuild; else a bird's-eye view on him. */
  enter(view?: OverviewView): void {
    this.on = true
    this.sheet.style.display = 'block'
    this.controls.enabled = true
    document.exitPointerLock?.()
    const [x, y, z] = this.feet()
    const cam = this.layer.camera
    if (view) {
      cam.position.set(...view.pos)
      this.controls.target.set(...view.target)
    } else {
      cam.position.set(x, y + 22, z - 8)
      this.controls.target.set(x, y + 1, z)
    }
    this.sweep()
    this.controls.update()
  }

  exit(): void {
    this.on = false
    this.sheet.style.display = 'none'
    this.controls.enabled = false
    this.cut.constant = NO_CUT
    this.layer.pawn.snapCamera()
  }

  toggle(): void {
    if (this.on) this.exit()
    else this.enter()
  }

  view(): OverviewView {
    const p = this.layer.camera.position
    const t = this.controls.target
    return { on: this.on, pos: [p.x, p.y, p.z], target: [t.x, t.y, t.z] }
  }

  private tick(dt: number): void {
    // Distance to his feet, not to the moving target: measured to the target, the swing toward the station centre
    // pulled the distance back under FAR_M and the focus flipped every few frames (review 2026-12-05).
    const feet = this.feet()
    const f = overviewFocus(this.layer.camera.position.distanceTo(this.desired.set(...feet)), feet)
    this.layer.pawn.bodyOpacity = 1 // the third-person fade (camera pulled in at a wall) must not hide him from above
    this.controls.target.lerp(this.desired.set(...f.target), Math.min(1, dt * 4))
    this.cut.constant = this.cutAbove ? (f.cutY ?? NO_CUT) : NO_CUT
    this.controls.update(dt)
    this.sweepAcc += dt
    if (this.sweepAcc >= SWEEP_S) this.sweep()
  }

  /** Gives every material in the station the cut (materials made later, e.g. a new visitor's, at the next sweep). */
  private sweep(): void {
    this.sweepAcc = 0
    this.layer.scene.traverse((o: Object3D) => {
      const m = (o as Object3D & { material?: Material | Material[] }).material
      for (const mat of Array.isArray(m) ? m : m ? [m] : []) {
        if (mat.clippingPlanes?.[0] === this.cut) continue
        mat.clippingPlanes = [this.cut]
        mat.needsUpdate = true
      }
    })
  }

  dispose(): void {
    this.cut.constant = NO_CUT
    this.unpatch()
    this.controls.dispose()
    this.sheet.remove()
  }
}
