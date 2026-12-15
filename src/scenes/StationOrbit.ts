/**
 * Station in orbit (owner 2026-12-05): "the opening spacecraft in Playbox in this game setting is orbital station, so
 * moving it by WASD keys would not move it. It's being controlled independently from character ... unless user is
 * docked to station like to a vehicle, we do not control it like a spacecraft. Only orbital view around the station."
 *
 * The system layer (star, planets on their orbits, turning prograde) with the station on its own orbit round its
 * planet (`stationOrbit`: altitude and inclination from the profile), and an orbit camera that rides with it: drag
 * tumbles freely (owner 2026-12-08, "Free tumble (A)": over the poles, no fixed up), the wheel zooms out to the
 * planet, right-drag pans. No key moves the station. Tab goes inside to him (Q105:
 * one play scene, two views; `modules/stationViews.ts`). The hull is the exterior of Q88 (core, technical ring, docks:
 * `entities/defs/stationExterior.ts`, owner 2026-12-05: "swap the exterior hull in"), its core's axis on the planet's.
 *
 * A view over the session's world (`world/WorldRuntime.ts`, docs/architecture/UNIVERSE-RUNTIME.md): the system layer,
 * the hull, the `space` renderer and the clock are the world's, built once and kept across views. The orbit view owns
 * only the camera's controls, the hull stop and its share of the canvas; the station scene that shows it keeps stepping
 * the station and the clock underneath.
 */
import { arTier2 } from '@/ui/arView'
import { DoubleSide, Group, LatheGeometry, Mesh, MeshBasicMaterial, Quaternion, Raycaster, Scene, Vector2, Vector3 } from 'three'
import { TrackballControls } from 'three/examples/jsm/controls/TrackballControls.js'
import { EntityWorld, createPalette } from '@/entities'
import { coreOutline, exteriorDefs, exteriorPlacements } from '@/entities/defs/stationExterior'
import { mountTernBerth, ternBerthPose, ternNode, type TernNode } from '@/station/ternBerth'
import { heightLine } from '@/vehicles/heightReadout'
import { LATHE_YAW, SIDES } from '@/universe/stationShape'
import { EXTERIOR_RAMP_STEPS, PALETTE, createToonRamp } from '@/render/palette'
import { EXTERIOR_LOOK } from './StationExterior'
import { DECK_SECTION_MID_M, HULL_GAP_M, clampToHull, focusTarget, interiorToExterior, refocus } from './orbitFocus'
import type { SystemLayer } from '@/layers/system/SystemLayer'
import { systemPart } from '@/world/parts'
import { GroundTrack } from '@/layers/system/groundTrack'
import { starDirectionInBody, type StationSpec } from '@/universe/station'
import { capNadirParentLocal } from '@/universe/frames'
import type { WorldRuntime } from '@/world/WorldRuntime'
import type { OrbitView, OrbitViewFactory } from '@/world/views'
import { fitCamera } from '@/render/fovByAspect'

/** The station's local zenith: away from the planet (Q118 cap-nadir, tilted by Q120), a fixed vector in its frame. */
export const zenithLocal = (spec: Pick<StationSpec, 'attitude' | 'capTiltDeg'>): Vector3 =>
  spec.attitude === 'cap-nadir' ? capNadirParentLocal(spec.capTiltDeg ?? 0).negate() : new Vector3(0, -1, 0)

/**
 * Carries the camera with the station for one step: its place, its target and its up are held in the station's own
 * frame (`qBefore` the station's turn before the step, `qAfter` after it; `pBefore` / `pAfter` its position). The up is
 * carried, never reset to the zenith: the free tumble (owner 2026-12-08) keeps whatever roll the player turned to,
 * while the station's own turn does not drift the view.
 */
/** Off the berth by more than this, the orbit view tags the Tern with her height (H4.4 cue 3), m. */
export const TERN_TAG_OFF_BERTH_M = 50

/**
 * The orbit view's tag on the Tern (owner, after flying the descent: "perhaps same orbit ui as station?"): her height over
 * the ground while the helm flies her off the berth; null (no tag) at the berth or with no one flying her over a ground.
 */
export function ternTagText(node: TernNode): string | null {
  if (!node.height) return null
  const b = ternBerthPose().position
  const p = node.frame.local.position
  if (Math.hypot(p.x - b[0], p.y - b[1], p.z - b[2]) <= TERN_TAG_OFF_BERTH_M) return null
  return `Tern · ${heightLine(node.height(), node.grounded ?? false)}`
}

export function carryWithStation(
  cam: { position: Vector3; up: Vector3 },
  target: Vector3,
  pBefore: Vector3,
  qBefore: Quaternion,
  pAfter: Vector3,
  qAfter: Quaternion,
): void {
  const inv = new Quaternion().copy(qBefore).invert()
  cam.position.sub(pBefore).applyQuaternion(inv).applyQuaternion(qAfter).add(pAfter)
  target.sub(pBefore).applyQuaternion(inv).applyQuaternion(qAfter).add(pAfter)
  cam.up.applyQuaternion(inv).applyQuaternion(qAfter).normalize()
}

/** Past this many metres from its target the camera is outside everything: no hull test. */
const HULL_TEST_M = 900

/** The world's part this view adds (the system layer is `world/parts.ts`'s `systemPart`). */
export const ORBIT_HULL_PART = 'orbit-hull'

interface Hull {
  /** On the orbit, in layer units. */
  hull: Group
  /** The exterior in metres, scaled to the layer's units. */
  body: Scene
  /** The unseen core outline the hull stop casts against. */
  coreHull: Mesh
  /** Each frame: the Tern where her node on the frame tree says, her sails as the station's Tern has them. */
  followTern(): void
}

/** The one-station exterior in the system layer's scene: the frame's attitude (Q118: cap to the planet), the decks' origin on the orbit. */
function hullPart(world: WorldRuntime, layer: SystemLayer, stationId: string): Promise<Hull> {
  return world.part(
    ORBIT_HULL_PART,
    () => {
      const u = layer.params.unitsPerMetre
      const ramp = createToonRamp(EXTERIOR_RAMP_STEPS) // Q123: vacuum, the away side near-black
      const hull = new Group()
      hull.name = 'station-orbit:hull'
      // In the decks' own frame (`universe/stationShape.ts`): its origin (deck 0's floor on the axis) on the orbit.
      const body = new Scene()
      body.scale.setScalar(u)
      hull.add(body)
      hull.userData.insideHidden = true // from inside, the windows look out past it (UNIVERSE-RUNTIME S3)
      layer.scene.add(hull)
      const entities = new EntityWorld({ scene: body, palette: createPalette({ slots: PALETTE, ramp }), defs: exteriorDefs(), look: EXTERIOR_LOOK })
      entities.build(exteriorPlacements('exterior'))
      // the Tern (owner 2026-12-08: "place it in the world"), in the same station metres; she takes her place from her
      // node on the world's frame tree, which the station's live Tern writes (owner 2026-12-08: "Yes, frame tree")
      const tern = mountTernBerth(body, ramp)
      const node = ternNode(layer.frames, stationId)
      const followTern = () => {
        tern.followNode(node.frame)
        tern.framePoses(undefined, node.clock)
        tern.setGrounded(node.grounded ?? false) // her boards as the live Tern has them (H4.4)
      }
      // The hull stop's target: the core's outline as an unseen lathe (the ring, spokes and docks stand at deck height
      // round it, and the batched exterior cannot be hit part by part; a stop on them held him ~300 m out).
      const coreHull = new Mesh(new LatheGeometry(coreOutline().map(([r, y]) => new Vector2(r, y)), SIDES), new MeshBasicMaterial({ side: DoubleSide }))
      coreHull.rotation.y = LATHE_YAW
      coreHull.visible = false
      body.add(coreHull)
      // The layer places it from its frame tree with the bodies (S5), so every view that ticks the layer sees it in orbit.
      const unride = layer.ride(hull, stationId)
      const dispose = () => {
        unride()
        tern.dispose()
        entities.dispose()
        coreHull.geometry.dispose()
        ;(coreHull.material as MeshBasicMaterial).dispose()
        hull.removeFromParent()
        ramp.dispose()
      }
      return { hull, body, coreHull, followTern, dispose }
    },
    (h) => h.dispose(),
    world.profileStamp(),
  )
}

/**
 * The orbit view (owner 2026-12-05: "Only orbital view around the station"), centred on his place in the core (Q103)
 * when `focusM` is given, else on the deck section's middle.
 */
export const createOrbitView: OrbitViewFactory = async (world, container, focusM, focusNow): Promise<OrbitView> => {
  const offs: (() => void)[] = []
  const profile = await world.profile()
  const layer = await systemPart(world)
  layer.enter({ simTime: world.clock.t, camera: { position: [0, 0, 0], quaternion: [0, 0, 0, 1] } })
  offs.push(() => void layer.exit())
  const u = layer.params.unitsPerMetre
  const { hull, coreHull, followTern } = await hullPart(world, layer, profile.station.id)
  const renderer = world.renderer('space')
  const canvas = renderer.domElement

  // The ground track on the planet (owner 2026-12-05: the NASA-map wave), turning with the ground; the AR switch shows it.
  const track = new GroundTrack({
    station: profile.station,
    stationFrame: layer.frames.frame(profile.station.id)!,
    unitsPerMetre: u,
    starDirection: (t, out) => starDirectionInBody(layer.frames, profile.station.parent, t, out),
  })
  layer.scene.getObjectByName(profile.station.parent.id)?.add(track.group)
  track.update(world.clock.t)
  offs.push(() => track.dispose())
  // a tier-2 element (readouts F5 a, R4): the AR switch (Z) shows and hides it with the rest; G's own toggle folded in
  offs.push(arTier2(track))

  // The orbit's centre on the hull: his place (Q103), or the deck section's middle.
  const focus = new Vector3()
  if (focusM) {
    const [fx, fy, fz] = interiorToExterior(focusM)
    focus.set(fx, fy, fz).multiplyScalar(u)
  } else focus.set(0, DECK_SECTION_MID_M * u, 0)
  focus.applyQuaternion(hull.quaternion) // station-local → the layer's axes (the hull is no longer inertial)
  // The hull rides the station's frame in the layer's one tree (UNIVERSE-RUNTIME S2, S5): the same tree places the planet
  // and the Moon, and the station's window backdrop reads the same frames, so in and out agree at every t.

  // Orbit camera on the station, riding with it: each frame the camera keeps its place, target and up in the station's
  // own frame, so it moves by the station's step and turns with it. It opens with the local zenith up (Q118, owner
  // 2026-12-05: "position with the [cupola] down and have an overlook on the earth": the station's −Y, away from the
  // planet, so Earth is below and the cap points down at it); from there the drag tumbles freely over the poles (owner
  // 2026-12-08, "Free tumble (A)"), and the up is the player's. The layer's camera is shared, so its up comes back when
  // the view goes.
  const camera = layer.camera
  const upBefore = camera.up.clone()
  offs.push(() => void camera.up.copy(upBefore))
  const ZENITH_LOCAL = zenithLocal(profile.station)
  camera.up.copy(ZENITH_LOCAL).applyQuaternion(hull.quaternion)
  const controls = new TrackballControls(camera, canvas)
  controls.rotateSpeed = 3
  controls.dynamicDampingFactor = 0.15
  controls.keys = ['', '', ''] // no held key switches the drag (its A/S/D defaults would catch WASD)
  controls.minDistance = 0.5 * u // the hull stop holds him outside the wall
  camera.far = layer.reach.systemFarU // the system's own reach (`universe/reach.ts`); the window pass sets its own while he is inside
  camera.near = 0.1 * u // 0.1 m: the windows up close (the layer's 2.5 m would cut them); the log depth keeps the far range
  camera.updateProjectionMatrix()
  // out to the planet, and to the Moon's far side (Q100) so planet, Moon and station fit one view
  const moonA = profile.station.parent.moon?.orbit.semiMajorAxis ?? 0
  controls.maxDistance = Math.max(4000, profile.station.parent.radiusM * 6, moonA * 2.5) * u
  controls.target.copy(hull.position).add(focus)
  // beside the station and a little above it (station −Y is the zenith): the cap below, Earth beyond it
  // (1000 m to the side, 1200 m on, 520 m up the zenith: at Q118's untilted cap that was (1000, −520, 1200))
  const onward = new Vector3().crossVectors(ZENITH_LOCAL, new Vector3(1, 0, 0)).normalize()
  const offset = new Vector3(1000, 0, 0).addScaledVector(onward, 1200).addScaledVector(ZENITH_LOCAL, 520)
  camera.position.copy(controls.target).add(offset.multiplyScalar(u).applyQuaternion(hull.quaternion))
  controls.update()
  offs.push(() => controls.dispose())

  offs.push(world.attach('space', container, (w, h) => {
    fitCamera(camera, w, h) // portrait keeps the fov across (mobile M0)
    controls.handleResize() // the trackball maps the drag on the canvas's own box
    track.setResolution(w, h)
  }, 'cursor:grab;'))

  // The hull stop: cast from far out along the line target → camera back in; the first hit is the hull's outside.
  const ray = new Raycaster()
  const dir = new Vector3()
  const from = new Vector3()
  const holdOutside = () => {
    dir.subVectors(camera.position, controls.target)
    const d = dir.length()
    if (d > HULL_TEST_M * u || d === 0) return
    dir.divideScalar(d)
    from.copy(controls.target).addScaledVector(dir, HULL_TEST_M * u)
    ray.set(from, dir.negate())
    ray.far = HULL_TEST_M * u
    const hit = ray.intersectObject(coreHull, false)[0]
    const out = hit ? HULL_TEST_M * u - hit.distance : null
    const keep = clampToHull(d, out, HULL_GAP_M * u, controls.minDistance)
    if (keep !== d) camera.position.copy(controls.target).addScaledVector(dir, keep)
  }

  // the Tern's height tag (H4.4 cue 3): a line over the view while she is flown off the berth
  const node = ternNode(layer.frames, profile.station.id)
  const tag = typeof document !== 'undefined' ? document.createElement('div') : null
  if (tag) {
    tag.className = 'tern-height-tag'
    tag.style.cssText = 'position:absolute;left:50%;top:12px;transform:translateX(-50%);padding:4px 10px;border-radius:4px;background:rgba(0,0,0,0.55);color:#e8f4ff;font:14px/1.3 system-ui,sans-serif;pointer-events:none;z-index:5;display:none'
    container.appendChild(tag)
    offs.push(() => tag.remove())
  }

  const pBefore = new Vector3()
  const qBefore = new Quaternion()
  const next = new Vector3()
  return {
    frame(dtFrame: number) {
      // the station's place and turn before this frame's step (the camera sits as this frame's drag and pan left it) ...
      pBefore.copy(hull.position)
      qBefore.copy(hull.quaternion)
      layer.tick(dtFrame) // reads the world's clock (stepped by the station's fixed steps); places the hull; streams detail
      followTern()
      if (tag) {
        const text = ternTagText(node)
        tag.style.display = text ? 'block' : 'none'
        if (text && tag.textContent !== text) tag.textContent = text
      }
      // ... and the camera carried with it, up included
      carryWithStation(camera, controls.target, pBefore, qBefore, hull.position, hull.quaternion)
      // on what he drives now (owner 2026-12-13: "lock tab/outside view to whatever is driven atm")
      if (focusNow) refocus(controls.target, camera.position, focusTarget(focusNow(), u, hull.position, hull.quaternion, next))
      track.update(world.clock.t)
      controls.update()
      hull.updateMatrixWorld(true) // the raycast must see this frame's hull, not the last render's
      holdOutside()
      renderer.render(layer.scene, camera)
    },
    dispose() {
      for (const off of offs.reverse()) off()
      offs.length = 0
    },
  }
}
