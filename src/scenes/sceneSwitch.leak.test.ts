// @vitest-environment happy-dom
/**
 * L0 exit test (PLAN §4 L0): switch between two scenes 10 times through the real
 * shell (router → GameView → GlobalMenu clicks → ModuleMount) and assert live
 * resource handles return to baseline.
 *
 * Known positive FIRST: a scene that leaks one 'geometry' handle per mount must
 * make the same check fail, with the exact leaked count.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick } from 'vue'
import type { App as VueApp } from 'vue'
import { createPinia } from 'pinia'
import { createMemoryHistory } from 'vue-router'
import type { Router } from 'vue-router'
import App from '@/App.vue'
import { createAppRouter } from '@/router'
import { moduleLifecycleIdle } from '@/components/modules/lifecycleQueue'
import {
  SceneModule,
  registerScene,
  unregisterScene,
  resourceLedger,
  getScene,
  setDefaultSceneId,
} from '@/scenes/registry'
import { WorldRuntime } from '@/world/WorldRuntime'
import { borrowWorld, setDefaultWorldBuilders } from '@/world/session'
import type { ViewState, ViewSwitchable } from '@/world/views'
import { fakeBuilders } from '@/world/world.testkit'

// --- test scenes ------------------------------------------------------------

/** Tracks a DOM node correctly, then leaks one 'geometry' handle per mount. */
class LeakyScene extends SceneModule {
  readonly id = 'leaky-scene'
  protected async onMount(container: HTMLElement): Promise<void> {
    const el = document.createElement('div')
    container.appendChild(el)
    this.track('dom', () => el.remove())
    this.leak('geometry') // the planted defect
  }
  protected async onUnmount(): Promise<void> {}
}

/** What a view saw of the world at each mount (the identity check reads it). */
interface WorldSight {
  view: string
  world: WorldRuntime
  part: object
  canvas: HTMLCanvasElement
  t: number
}
let sights: WorldSight[] = []
/** Every build of the test's world part, in any world: one per session when nothing rebuilds. */
let partBuilds = 0

/** A view over the session's world (as `StationOrbit` and `StationModule` are): borrows the part, canvas and clock. */
class BorrowingView extends SceneModule {
  constructor(readonly id: string) {
    super()
  }
  protected async onMount(container: HTMLElement): Promise<void> {
    const { world, release } = borrowWorld()
    this.track('world', release)
    await this.see(world, container)
  }
  protected async see(world: WorldRuntime, container: HTMLElement): Promise<void> {
    const part = await world.part('test-system', () => ({ build: ++partBuilds }), () => undefined)
    this.track('canvas', world.attach('space', container, () => undefined))
    sights.push({ view: this.id, world, part, canvas: world.renderer('space').domElement, t: world.clock.t })
    world.clock.step(1) // time passes while it is on screen
  }
  protected async onUnmount(): Promise<void> {}
}

/** The planted defect: a scene that builds its own world on every mount (what every scene did before the runtime). */
class RebuildingView extends BorrowingView {
  protected override async onMount(container: HTMLElement): Promise<void> {
    const world = new WorldRuntime(fakeBuilders())
    this.track('world', () => world.dispose())
    await this.see(world, container)
  }
}

/** One world for the whole run: built once, the same instance, canvas and part every mount, its clock never back. */
function worldIdentity(seen: readonly WorldSight[]) {
  const worlds = new Set(seen.map((s) => s.world)).size
  const canvases = new Set(seen.map((s) => s.canvas)).size
  const parts = new Set(seen.map((s) => s.part)).size
  const clockBack = seen.some((s, i) => i > 0 && s.world === seen[i - 1]!.world && s.t < seen[i - 1]!.t)
  const pass = worlds === 1 && canvases === 1 && parts === 1 && partBuilds === 1 && !clockBack
  return { mounts: seen.length, worlds, canvases, parts, partBuilds, clockBack, pass }
}

// --- harness ----------------------------------------------------------------

let app: VueApp | null = null
let root: HTMLElement | null = null
let router: Router

async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await nextTick()
    await moduleLifecycleIdle()
    await new Promise((r) => setTimeout(r, 0))
  }
}

async function boot(): Promise<void> {
  setDefaultSceneId('mock') // happy-dom has no WebGL; the playbox is checked in the browser
  setDefaultWorldBuilders(fakeBuilders())
  sights = []
  partBuilds = 0
  root = document.createElement('div')
  document.body.appendChild(root)
  router = createAppRouter(createMemoryHistory())
  app = createApp(App)
  app.use(createPinia())
  app.use(router)
  await router.push('/')
  await router.isReady()
  app.mount(root)
  await settle()
}

function click(selector: string): void {
  const el = document.querySelector<HTMLElement>(selector)
  if (!el) throw new Error(`no element for ${selector}`)
  el.click()
}

async function pickScene(id: string): Promise<void> {
  click('[data-testid="menu-button"]')
  await settle()
  click(`[data-scene="${id}"]`)
  await settle()
}

interface SwitchReport {
  baseline: number
  afterExit: number
  /** handles opened during the run (proves the check counted something) */
  allocatedDuring: number
  leaked: Record<string, number>
  switches: number
  pass: boolean
}

/** Enter /game on `a`, switch a↔b `switches` times via the menu, exit to landing. */
async function runSwitchLeakCheck(a: string, b: string, switches = 10): Promise<SwitchReport> {
  const before = { ...resourceLedger.liveKinds() }
  const baseline = resourceLedger.live
  const allocatedBefore = resourceLedger.allocated

  await router.push('/game')
  await settle()
  await pickScene(a)
  for (let i = 0; i < switches; i++) await pickScene(i % 2 === 0 ? b : a)
  await router.push('/')
  await settle()

  const afterExit = resourceLedger.live
  const leaked: Record<string, number> = {}
  for (const [k, n] of Object.entries(resourceLedger.liveKinds())) {
    const d = n - (before[k] ?? 0)
    if (d !== 0) leaked[k] = d
  }
  const allocatedDuring = resourceLedger.allocated - allocatedBefore
  return { baseline, afterExit, allocatedDuring, leaked, switches, pass: afterExit === baseline }
}

beforeEach(boot)
afterEach(() => {
  app?.unmount()
  root?.remove()
  app = null
  setDefaultWorldBuilders(undefined)
  vi.restoreAllMocks()
})

// --- known positive (must run and fail the check first) ---------------------

describe('scene-switch leak check — known positive', () => {
  beforeEach(() => registerScene({ id: 'leaky', title: 'Leaky', factory: () => new LeakyScene() }))
  afterEach(() => unregisterScene('leaky'))

  it('FAILS on a scene that leaks one geometry per mount', async () => {
    // mock ↔ leaky, 10 switches starting on mock: leaky mounts 5 times
    const report = await runSwitchLeakCheck('mock', 'leaky', 10)
    console.info('[leak-check known positive]', JSON.stringify(report))
    expect(report.pass).toBe(false)
    expect(report.leaked).toEqual({ geometry: 5 })
    expect(report.afterExit - report.baseline).toBe(5)
    // leaky: 5 × (dom tracked + geometry leaked)
    expect(report.allocatedDuring).toBe(10)
  })
})

// --- real run -----------------------------------------------------------------

describe('scene-switch leak check — registered scenes', () => {
  it('mock ↔ pulse, 10 switches: live handles return to baseline', async () => {
    const events: string[] = []
    const pulseProto = Object.getPrototypeOf(getScene('pulse')!.factory())
    const mockProto = Object.getPrototypeOf(getScene('mock')!.factory())
    for (const [name, proto] of [['pulse', pulseProto], ['mock', mockProto]] as const) {
      const mount = proto.mount
      const unmount = proto.unmount
      vi.spyOn(proto, 'mount').mockImplementation(async function (this: unknown, ...args: unknown[]) {
        events.push(`+${name}`)
        return mount.apply(this, args)
      })
      vi.spyOn(proto, 'unmount').mockImplementation(async function (this: unknown) {
        await unmount.apply(this)
        events.push(`-${name}`)
      })
    }

    const report = await runSwitchLeakCheck('mock', 'pulse', 10)
    console.info('[leak-check real]', JSON.stringify(report), events.join(' '))

    expect(report.pass).toBe(true)
    expect(report.leaked).toEqual({})
    // pulse mounts 5 times × (dom + listener + raf): the check counted real handles
    expect(report.allocatedDuring).toBe(15)
    // strictly one module mounted at a time: +a -a +b -b ...
    expect(events.length).toBe(2 * 11)
    for (let i = 0; i < events.length; i += 2) {
      expect(events[i]![0]).toBe('+')
      expect(events[i + 1]).toBe(`-${events[i]!.slice(1)}`)
    }
    expect(document.querySelectorAll('canvas').length).toBe(0)
  })
})

// --- one world across switches (docs/architecture/UNIVERSE-RUNTIME.md) ----------------------------------------------

describe('scene switch keeps the world — known positive', () => {
  beforeEach(() => {
    registerScene({ id: 'view-a', title: 'View A', factory: () => new BorrowingView('view-a') })
    registerScene({ id: 'rebuilder', title: 'Rebuilder', factory: () => new RebuildingView('rebuilder') })
  })
  afterEach(() => (unregisterScene('view-a'), unregisterScene('rebuilder')))

  it('FAILS on a scene that builds its own world each mount', async () => {
    const report = await runSwitchLeakCheck('view-a', 'rebuilder', 10)
    const id = worldIdentity(sights)
    console.info('[world identity known positive]', JSON.stringify(id))
    expect(id.pass).toBe(false)
    // view-a mounts 6 times on the session's world (one build); the rebuilder mounts 5 times, one world each
    expect(id.mounts).toBe(11)
    expect(id.worlds).toBe(6)
    expect(id.partBuilds).toBe(6)
    expect(report.pass).toBe(true) // it disposes what it builds: no leak, only waste
  })
})

describe('scene switch keeps the world', () => {
  beforeEach(() => {
    registerScene({ id: 'view-a', title: 'View A', factory: () => new BorrowingView('view-a') })
    registerScene({ id: 'view-b', title: 'View B', factory: () => new BorrowingView('view-b') })
  })
  afterEach(() => (unregisterScene('view-a'), unregisterScene('view-b')))

  it('view-a <-> view-b, 10 switches: one world, built once; the clock runs on; closed on leaving /game', async () => {
    const report = await runSwitchLeakCheck('view-a', 'view-b', 10)
    const id = worldIdentity(sights)
    console.info('[world identity]', JSON.stringify(id), JSON.stringify(report.leaked))
    expect(id.mounts).toBe(11)
    expect(id).toMatchObject({ worlds: 1, canvases: 1, parts: 1, partBuilds: 1, clockBack: false, pass: true })
    expect(sights.map((s) => s.t)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(sights[0]!.world.builds.get('renderer:space')).toBe(1)
    // leaving /game closes the session: the world's entries are gone with it
    expect(sights[0]!.world.isDisposed).toBe(true)
    expect(report.pass).toBe(true)
    expect(report.leaked).toEqual({})
  })
})

// --- views of one composition (Q105 option A): the menu switches the view, the run stays mounted ------------------

/** One scene with two views, like the station: counts its mounts and the views it was asked for. */
let compMounts = 0
let viewCalls: ViewState[] = []
class TwoViewScene extends BorrowingView implements ViewSwitchable {
  readonly composition = 'comp'
  view: ViewState
  constructor(id: string, start: ViewState) {
    super(id)
    this.view = start
  }
  protected override async onMount(container: HTMLElement): Promise<void> {
    compMounts++
    await super.onMount(container)
  }
  setView(view: ViewState): void {
    viewCalls.push(view)
    this.view = view
  }
}

describe('menu between views of one scene', () => {
  beforeEach(() => ((compMounts = 0), (viewCalls = [])))
  afterEach(() => (unregisterScene('comp-in'), unregisterScene('comp-out')))

  it('known positive: two entries that are not views of one another remount every pick', async () => {
    registerScene({ id: 'comp-in', title: 'In', factory: () => new TwoViewScene('comp-in', 'inside') })
    registerScene({ id: 'comp-out', title: 'Out', factory: () => new TwoViewScene('comp-out', 'orbit') })
    await runSwitchLeakCheck('comp-in', 'comp-out', 10)
    expect(compMounts).toBe(11)
    expect(viewCalls).toEqual([])
  })

  it('comp-in <-> comp-out, 10 picks: mounted once, the view switched 10 times, the world built once', async () => {
    registerScene({ id: 'comp-in', title: 'In', view: { of: 'comp', state: 'inside' }, factory: () => new TwoViewScene('comp-in', 'inside') })
    registerScene({ id: 'comp-out', title: 'Out', view: { of: 'comp', state: 'orbit' }, factory: () => new TwoViewScene('comp-out', 'orbit') })
    const report = await runSwitchLeakCheck('comp-in', 'comp-out', 10)
    expect(compMounts).toBe(1)
    expect(viewCalls).toEqual(['orbit', 'inside', 'orbit', 'inside', 'orbit', 'inside', 'orbit', 'inside', 'orbit', 'inside'])
    expect(worldIdentity(sights)).toMatchObject({ mounts: 1, partBuilds: 1 })
    expect(report.pass).toBe(true)
    expect(report.leaked).toEqual({})
  })
})
