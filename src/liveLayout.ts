/**
 * Live layout, page side (owner 2026-12-05: "work on station shape and layout in real time ... it will ignore normal
 * game flow and reload directly during user play skipping the menu, refreshing only station around player not his
 * position or game state"). Dev builds only; `main.ts` loads it when the URL has `?live=layout`.
 *
 * - Entry: skips the menu straight into the free station scene (`StationModule` without autoStart): no episode
 *   director, no prompts forcing a phase, no time-outs. The crowd and clock run; `&crowd=0` keeps the station empty.
 * - Hot rebuild: on `live:layout` from `vite-plugins/liveLayout.ts` the scene is imported again with the edited chain fresh
 *   and remounted. Kept: his feet and facing, the universe clock (so the station clock and who is on shift), the
 *   narrative state. Rebuilt: everything the scene builds (meshes, Rapier colliders, nav grid, doors, prompt points,
 *   the crowd: the personnel come back by the clock, visitors called with V do not). Pointer lock is lost with the
 *   canvas: click once. An edit that fails to import leaves the running station as it was.
 * - Reload: the snapshot is saved to sessionStorage every second and restored on load, so a full page reload (an
 *   edit outside the station scene) puts him back too.
 * - Tab (owner 2026-12-05: "switching between the cameras ... from outside station orbital view to the inside
 *   third-person character view"; Q105 option A): the station scene's own view switch (`modules/stationViews.ts`), so
 *   the live station goes out to orbit and back without a remount. An edit while outside rebuilds the station and
 *   keeps him outside. The overview (`O`) is a proxy layer of the inside view only.
 */
import type { Router } from 'vue-router'
import type { Pinia } from 'pinia'
import { StationModule } from '@/modules/StationModule'
import { createOrbitView } from '@/scenes/StationOrbit'
import type { ViewState } from '@/world/views'
import { registerScene } from '@/scenes/registry'
import { useSceneStore } from '@/stores/scenes'
import { universe } from '@/dev/stationDebug'
import { freeSpotNear } from '@/dev/liveSpot'
import { LiveOverview, type OverviewView } from '@/dev/liveOverview'
import type { SectorBox } from '@/station/sectorLayout'

export interface LiveParams {
  on: boolean
  crowd: boolean
}

export function liveParams(search: string): LiveParams {
  const q = new URLSearchParams(search)
  return { on: q.get('live') === 'layout', crowd: q.get('crowd') !== '0' }
}

export interface LiveSnapshot {
  v: 1
  feet: [number, number, number]
  heading: [number, number, number]
  /** Universe seconds (the station clock reads them). */
  t: number
  /** The narrative engine's state (plain JSON). */
  narrative?: unknown
  /** The overview camera (`O`), when it was open. */
  view?: OverviewView
  savedAt: number
}

const KEY = 'live-layout:snapshot'
const SCENE_ID = 'live-layout'

const vec3 = (v: unknown): v is [number, number, number] => Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n))

export function parseSnapshot(text: string | null): LiveSnapshot | null {
  if (!text) return null
  try {
    const s = JSON.parse(text) as Partial<LiveSnapshot>
    return s.v === 1 && vec3(s.feet) && vec3(s.heading) && typeof s.t === 'number' ? (s as LiveSnapshot) : null
  } catch {
    return null
  }
}

type Station = NonNullable<ReturnType<typeof universe>['station']>

function capture(mod: StationModule, st: Station, view?: OverviewView): LiveSnapshot {
  const w = st.layer.walker
  return {
    v: 1,
    feet: [w.position.x, w.feetY, w.position.z],
    heading: [w.heading.x, w.heading.y, w.heading.z],
    t: mod.time.t,
    narrative: JSON.parse(JSON.stringify(st.engine.state)),
    view,
    savedAt: Date.now(),
  }
}

function restore(mod: StationModule, st: Station, s: LiveSnapshot): void {
  mod.time.t = Math.max(mod.time.t, s.t) // the session's clock ran on while he was outside: never back
  if (s.narrative && typeof s.narrative === 'object') Object.assign(st.engine.state, s.narrative)
  const boxes = (st.layer.walker as unknown as { boxes: readonly SectorBox[] }).boxes
  const spot = freeSpotNear(boxes, s.feet) ?? s.feet
  if (spot !== s.feet && spot.some((v, i) => v !== s.feet[i]))
    console.warn(`[live] his feet were inside a new solid at (${s.feet.map((v) => v.toFixed(2)).join(', ')}); moved ${Math.hypot(spot[0] - s.feet[0], spot[2] - s.feet[2]).toFixed(2)} m to (${spot.map((v) => v.toFixed(2)).join(', ')})`)
  st.layer.teleport(spot, s.heading)
}

/** Enters live mode: registers the live scene, skips the menu, wires the rebuild and the snapshot. */
export function startLive(deps: { router: Router; pinia: Pinia }): void {
  const params = liveParams(location.search)
  if (!params.on) return
  let Scene: typeof StationModule = StationModule
  let current: StationModule | null = null
  let pending = parseSnapshot(sessionStorage.getItem(KEY))
  let rebuildStart = 0
  /** The overview camera on the running station (rebuilt with it). */
  let overview: LiveOverview | null = null
  const snapshot = (st: Station) => capture(current!, st, overview?.view())
  /** The newest module built: only it takes the snapshot (two quick edits mount a module that is already stale). */
  let latest: StationModule | null = null
  /** The newest edit: an import that settles after a later one is dropped. */
  let seq = 0
  /** The view a rebuild comes back in (an edit while he is outside keeps him outside). */
  let nextView: ViewState = 'inside'
  /** A hot rebuild in progress: the overview reopens as he left it (only then). */
  let keepView = false

  registerScene({
    id: SCENE_ID,
    title: `Live layout (dev)${params.crowd ? '' : ', no crowd'}`,
    group: 'dev',
    factory: () => {
      const mod = (latest = new Scene({ orbit: createOrbitView, composition: SCENE_ID, view: nextView }))
      mod.on('station:view', (v) => {
        nextView = v as ViewState
        if (v === 'orbit' && overview?.on) overview.toggle() // the overview is a proxy on the inside view
        // Tab back in takes the mouse for steering (owner 2026-12-05: "pointer lock for steering"). Tab is the user
        // gesture and the inside switch lands within it; where the browser refuses, the first click still takes it.
        if (v === 'inside') {
          const r = document.querySelector('canvas')?.requestPointerLock() as unknown as Promise<void> | undefined
          r?.catch?.(() => {})
        }
      })
      current = null
      mod.on('station:ready', () => {
        const st = universe().station
        if (!st || mod !== latest) return
        if (pending) restore(mod, st, pending)
        // The overview stays a proxy behind O (owner 2026-12-05: "the game experience should only alter between the
        // outer and the character control for now"): he always lands in third person. Open only as he left it after a
        // hot rebuild (`keepView`), never on entry or on Tab back in.
        const view = pending && keepView ? pending.view : undefined
        keepView = false
        overview?.dispose()
        const host = document.querySelector('canvas')?.parentElement
        overview = host ? new LiveOverview(host, st.layer) : null
        if (view?.on && nextView === 'inside') overview?.enter(view)
        pending = null
        if (!params.crowd) {
          // The shifts bring the crew back through `spawnCrowd(...)[0]` (guarded by `if (!body)`): nobody arrives.
          st.layer.crowd.spawnCrowd = () => []
          st.layer.crowd.clear()
        }
        current = mod
        if (rebuildStart) console.info(`[live] station rebuilt in ${Math.round(performance.now() - rebuildStart)} ms`)
        rebuildStart = 0
      })
      return mod
    },
  })
  const scenes = useSceneStore(deps.pinia)
  scenes.select(SCENE_ID)
  // Another scene from the menu: the overview's sheet must not stay over its canvas.
  scenes.$subscribe(() => {
    if (scenes.activeId === SCENE_ID) return
    overview?.dispose()
    overview = null
    current = latest = null
  })

  void deps.router.replace(`/game${location.search}`)

  // Every second: the snapshot for a reload, and the empty station when asked (a sleep places the personnel at once).
  setInterval(() => {
    const st = universe().station
    if (!current || !st) return
    if (!params.crowd && st.layer.crowd.pawns.length) st.layer.crowd.clear()
    sessionStorage.setItem(KEY, JSON.stringify(snapshot(st)))
  }, 1000)

  // O: third person ↔ overview (Q101 asks whether it becomes a binding in Settings → Controls).
  window.addEventListener('keydown', (e) => {
    if (e.repeat || !current || current.view !== 'inside' || (e.target as HTMLElement | null)?.closest?.('input, textarea')) return
    const k = e.key.toLowerCase()
    if (k === 'o') overview?.toggle()
    else if (k === 'x' && overview?.on) overview.cutAbove = !overview.cutAbove // the cutaway, only inside the overview
  })

  const hot = import.meta.hot
  if (!hot) return
  const hello = () => {
    try {
      hot.send('live:hello')
    } catch {
      // the dev server is restarting; the next beat says hello
    }
  }
  hello()
  setInterval(hello, 5000)
  document.addEventListener('visibilitychange', hello) // a hidden tab's timers slow to once a minute
  hot.on('live:layout', async (d: { url: string; t: number; file: string }) => {
    const st = universe().station
    const snap = current && st ? snapshot(st) : pending
    console.info(`[live] ${d.file} changed: rebuilding the station`)
    rebuildStart = performance.now()
    const gen = ++seq
    let next: typeof StationModule
    try {
      next = ((await import(/* @vite-ignore */ `${d.url}?t=${d.t}`)) as { StationModule: typeof StationModule }).StationModule
    } catch (e) {
      if (gen === seq) console.error('[live] the edit does not import; the running station stays as it was', e)
      return
    }
    if (gen !== seq) return // a later edit is on its way
    Scene = next
    document.querySelectorAll('vite-error-overlay').forEach((e) => e.remove()) // the last broken edit's error, now fixed
    pending = snap
    keepView = true
    scenes.select(SCENE_ID) // in the view he was in (`nextView`)
  })
}
