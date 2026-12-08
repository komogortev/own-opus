/**
 * DEV scene (Forge L66, 2026-12-07): the first game scene that draws a forged asset through the bridge. The hero
 * yacht's current draft (`entities/defs/yachtTernDraft.ts`, rev 47) is mounted by `mountAsset` (the bench's own path),
 * on a flat floor under the bench's space light, and walked with the game's on-foot stack (Rapier `StationPhysics`,
 * `StationWalker`, `CharacterPawn`, `CameraRig`, through the forge's walk wrapper `BenchWalk` and its yard colliders).
 * Doors open as he comes near (the iris discs and the room leaves), E uses the console (the sail button folds the mast
 * fingers: the `sails` pose set), Tab inspects. The seed of the L1 Forge yard; the shipyard place is parked (12-07).
 *
 * L77 (2026-12-07): the Tern is a vehicle. Walking into the helm seat (`pilotBed`) takes the helm: the game's ship
 * (`vehicles/tern.ts`, `Ship.ts`) moves the craft (the mounted asset and his walk); the `sails` set folded holds it
 * to manoeuvring speeds, raised opens the high speeds; F toggles the autopilot (hold course / stop); E leaves the helm
 * and the seat at any point, on foot aboard; the autopilot keeps flying, or (off) the yacht coasts out.
 *
 * Dev menu → "Forge yard". `window.__forgeYard`: `feet()`, `place(x, y, z, hx?, hz?)`, `doors()`, `poses()`, `use()`,
 * `stats()` (draw calls and triangles of the last frame), `pilot()` (the helm's state).
 * The walk, the yard and the def load on mount, so the registry stays small.
 */
import { Box3, Color, DirectionalLight, GridHelper, Group, HemisphereLight, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three'
import { PALETTE, TOON_RAMP_STEPS, createToonRamp } from '@/render/palette'
import { PoseClock, assetFromModule } from '@/entities/asset'
import { assetFootprint, assetMaterials, bakedMeshes, mountAsset } from '@/entities/mountAsset'
import { TERN_FOLD_SET, TERN_HELM_SEAT, speedClass } from '@/vehicles/tern'
import { SceneModule } from './SceneModule'

/**
 * Which Tern the yard flies (L77). 'draft' = rev 47 (`yachtTernDraft.ts`, 6024 tris, LOD0 only): the only def with the
 * `sails` pose set the thrust gate keys on and the `pilotBed` helm seat. 'saved' = `yachtTern.ts` (rev 3, 3 LODs):
 * no poses, no seats, so it mounts and walks but has no helm to take. Folding rev 47 in is the owner's save step.
 */
const YARD_TERN: 'draft' | 'saved' = 'draft'
const loadTern = () =>
  YARD_TERN === 'draft'
    ? import('@/entities/defs/yachtTernDraft').then((m) => ['YACHT_TERN_DRAFT', m] as const)
    : import('@/entities/defs/yachtTern').then((m) => ['YACHT_TERN', m] as const)

/** The walk camera's near plane (the bench's WALK_NEAR, L14). */
const WALK_NEAR = 0.05

export class ForgeYard extends SceneModule {
  readonly id = 'forge-yard'

  protected async onMount(container: HTMLElement): Promise<void> {
    const [{ BenchWalk }, { yardLayout }, { pickNear, playCue }, { BenchPilot }, [defName, defMod]] = await Promise.all([
      import('@/forge/walk'),
      import('@/forge/yard'),
      import('@/forge/cues'),
      import('@/forge/pilot'),
      loadTern(),
    ])
    const asset = assetFromModule(defName, defMod as unknown as Record<string, unknown>)
    const def = asset.lods[0]!

    const root = document.createElement('div')
    root.style.cssText = 'position:absolute;inset:0;'
    container.appendChild(root)
    this.track('dom', () => root.remove())
    const renderer = new WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    root.appendChild(renderer.domElement)
    this.track('renderer', () => {
      renderer.dispose()
      renderer.forceContextLoss()
    })
    const hint = document.createElement('div')
    hint.style.cssText = 'position:absolute;left:50%;bottom:14px;transform:translateX(-50%);font:12px ui-monospace,monospace;color:#cbd5e1;background:rgba(0,0,0,.45);padding:3px 8px;border-radius:4px;pointer-events:none;'
    root.appendChild(hint)

    // the bench's 'space' light (bench.ts `light('space')`): one hard sun, a cool rim from behind, almost no fill
    const scene = new Scene()
    scene.background = new Color(PALETTE['forge.space'])
    const sun = new DirectionalLight(PALETTE['forge.light.sun'], 3.2)
    sun.position.set(-0.55, 0.7, -0.45)
    const rim = new DirectionalLight(PALETTE['forge.light.rim'], 1.4)
    rim.position.set(0.45, 0.25, 0.85)
    scene.add(sun, sun.target, rim, rim.target, new HemisphereLight(PALETTE['forge.light.sky'], PALETTE['forge.light.ground'], 0.12))
    const camera = new PerspectiveCamera(35, 1, WALK_NEAR, 5000)

    const ramp = createToonRamp(TOON_RAMP_STEPS)
    this.track('texture', () => ramp.dispose())
    const mats = assetMaterials(ramp)
    this.track('material', () => mats.dispose())

    // the asset, through the bridge: live (door leaves and posed parts apart), as the bench draws it at walking range
    const mounted = mountAsset(asset, { material: mats.material })
    // L77: the craft is what flies: the mounted asset and his walk (box figure, body); the floor stays
    const craft = new Group()
    craft.name = 'forge-yard.craft'
    craft.add(mounted.group)
    scene.add(craft)
    this.track('geometry', () => mounted.dispose())
    const clock = new PoseClock()

    // the yard: the asset's per-part colliders, the flat floor its doors stand on (dock: false), the door leaves
    const footprint = assetFootprint(def)
    const layout = yardLayout(def, asset.doors ?? [], footprint)
    const H = layout.floorHalf
    const floor = new Group()
    const grid = new GridHelper(H * 2, H, PALETTE['forge.grid'], PALETTE['forge.grid'])
    grid.position.y = 0.002
    floor.add(
      ...bakedMeshes({ def: 'forge.floor', collider: { mode: 'none' }, instancing: 'unique', parts: [{ name: 'floor', prim: { kind: 'cylinder', segments: 20 }, at: [0, -0.05, 0], size: [H * 2, 0.05, H * 2], slot: 'forge.floor' }] }, mats.material),
      grid,
    )
    scene.add(floor)
    this.track('geometry', () => floor.traverse((o) => (o as { geometry?: { dispose(): void } }).geometry?.dispose()))
    this.track('material', () => grid.dispose())

    const stand = new Group() // the walk's box figure slot (inspect only); his body is added beside it
    craft.add(stand)
    mounted.group.updateMatrixWorld(true)
    const whole = new Box3().setFromObject(mounted.group)
    const walk = await BenchWalk.create(camera, renderer.domElement, stand, hint, layout, asset.doors ?? [], footprint, whole)
    this.track('walk', () => walk.dispose())
    walk.setSeats(asset.seats ?? [])
    walk.onMode = (mode) => {
      camera.near = mode === 'walk' ? WALK_NEAR : camera.near
      camera.far = mode === 'walk' ? 5000 : camera.far
      camera.updateProjectionMatrix()
    }
    const use = (): string | null => {
      if (walk.mode !== 'walk' || !asset.cues?.length) return null
      const eye = walk.feetPos().clone().add(new Vector3(0, 1.6, 0))
      const hit = pickNear(def, asset.cues, eye, walk.walker.heading)
      if (!hit) return null
      playCue(hit.cue)
      const set = hit.cue.toggle ? asset.poses?.find((s) => s.name === hit.cue.toggle) : undefined
      if (set) clock.toggle(set, performance.now())
      return hit.cue.name
    }
    walk.onUse = () => use() !== null

    // L77: the helm. The speed class reads the asset's own pose sets through the clock.
    const foldSet = asset.poses?.find((s) => s.name === TERN_FOLD_SET)
    const poseStates = () => (foldSet ? { [foldSet.name]: clock.state(foldSet, performance.now()) } : {})
    const length = Math.max(10, footprint.max.z - footprint.min.z, footprint.max.x - footprint.min.x)
    const helm = new BenchPilot(craft, length, () => speedClass(poseStates()))
    this.track('ship', () => helm.dispose())
    walk.frame = craft
    walk.onSeat = (seat) => {
      if (seat.name === TERN_HELM_SEAT) walk.startPilot(helm)
    }

    const resize = () => {
      const w = root.clientWidth || 1
      const h = root.clientHeight || 1
      renderer.setSize(w, h)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(root)
    this.track('observer', () => ro.disconnect())

    const openOf = (name: string) => walk.doorRuns.find((r) => r.door.name === name)?.open ?? 0
    const handle = {
      feet: () => walk.feetPos().toArray().map((v) => Math.round(v * 100) / 100),
      place: (x: number, y: number, z: number, hx = -1, hz = 0) => walk.place(x, y, z, hx, hz),
      doors: () => Object.fromEntries(walk.doorRuns.map((r) => [r.door.name, Math.round(r.open * 100) / 100])),
      poses: () => Object.fromEntries((asset.poses ?? []).map((s) => [s.name, clock.state(s, performance.now())])),
      use,
      pilot: () => ({
        on: walk.pilot === helm,
        mode: helm.ship.mode,
        speed: +helm.ship.speed.toFixed(3),
        thrust: +helm.lastThrust.length().toFixed(3),
        speedClass: speedClass(poseStates()),
        cap: +helm.ship.cap.toFixed(2),
        autopilot: helm.autopilot,
        at: craft.position.toArray().map((v) => +v.toFixed(2)),
        yawDeg: +((2 * Math.atan2(craft.quaternion.y, craft.quaternion.w) * 180) / Math.PI).toFixed(1),
        seated: walk.seated?.name ?? null,
      }),
      stats: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
    }
    ;(window as unknown as { __forgeYard?: typeof handle }).__forgeYard = handle
    this.track('debug', () => delete (window as unknown as { __forgeYard?: unknown }).__forgeYard)

    let prev = performance.now()
    let raf = 0
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      const dt = Math.min(0.1, (now - prev) / 1000)
      prev = now
      if (walk.pilot !== helm) helm.idle(dt) // let go: the autopilot keeps flying, or the yacht coasts out
      walk.update(dt)
      mounted.setDoors(openOf)
      mounted.applyPoses(clock, now)
      renderer.render(scene, camera)
    }
    raf = requestAnimationFrame(loop)
    this.track('raf', () => cancelAnimationFrame(raf))
  }

  protected async onUnmount(): Promise<void> {
    // every handle is tracked; SceneModule.unmount releases them
  }
}
