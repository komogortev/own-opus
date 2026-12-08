import type { EngineModule } from '@/vendor/engine-core'
import { MockModule } from '@/modules/MockModule'
import { PlanetPreviewModule } from '@/modules/PlanetPreviewModule'
import { PlayboxModule } from '@/modules/PlayboxModule'
import { SurfaceModule } from '@/modules/SurfaceModule'
import { StationModule } from '@/modules/StationModule'
import { createOrbitView } from './StationOrbit'
import type { ViewState } from '@/world/views'
import { newGameMode } from '@/narrative/newGame'
import { SceneModule } from './SceneModule'
import { AssetGallery } from './AssetGallery'
import { StationExterior } from './StationExterior'
import { ForgeYard } from './ForgeYard'
import { ExperienceBench } from './ExperienceBench'

// Resource accounting lives in ./SceneModule (scenes import it without importing the registry).
export { SceneModule, ResourceLedger, resourceLedger, isResourceReporter } from './SceneModule'
export type { ResourceCounts, ResourceReporter } from './SceneModule'

// ---------------------------------------------------------------------------
// Dummy scene: an animated 2D canvas. Owns a canvas node, a rAF loop and a
// resize listener, all tracked, so the leak check has real handles to count.
// ---------------------------------------------------------------------------

export class PulseScene extends SceneModule {
  readonly id = 'pulse-scene'

  protected async onMount(container: HTMLElement): Promise<void> {
    const canvas = document.createElement('canvas')
    canvas.style.cssText = 'display:block;width:100%;height:100%;'
    container.appendChild(canvas)
    this.track('dom', () => canvas.remove())

    const fit = () => {
      canvas.width = container.clientWidth || 300
      canvas.height = container.clientHeight || 150
    }
    fit()
    window.addEventListener('resize', fit)
    this.track('listener', () => window.removeEventListener('resize', fit))

    const ctx = canvas.getContext('2d')
    let raf = 0
    const frame = (t: number) => {
      raf = requestAnimationFrame(frame)
      if (!ctx) return
      const { width: w, height: h } = canvas
      ctx.fillStyle = '#09090b'
      ctx.fillRect(0, 0, w, h)
      const r = Math.min(w, h) * (0.15 + 0.05 * Math.sin(t / 400))
      ctx.strokeStyle = '#f472b6'
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2)
      ctx.stroke()
      ctx.fillStyle = '#a1a1aa'
      ctx.font = '14px monospace'
      ctx.textAlign = 'center'
      ctx.fillText('PulseScene', w / 2, h / 2 + r + 28)
    }
    raf = requestAnimationFrame(frame)
    this.track('raf', () => cancelAnimationFrame(raf))
  }

  protected async onUnmount(): Promise<void> {
    // every handle is tracked; SceneModule.unmount releases them
  }
}

// ---------------------------------------------------------------------------
// Registry: id → { title, factory }
// ---------------------------------------------------------------------------

export interface SceneEntry {
  id: string
  title: string
  /** 'dev' scenes are listed under a separate menu heading; 'watch' scenes are not listed (watch mode picks them). Default 'play'. */
  group?: 'play' | 'dev' | 'watch'
  factory: () => EngineModule
  /**
   * This scene is a view of a composition (Q105): picked while a scene of that composition is mounted, the store
   * switches its view instead of building a new one (the run goes on).
   */
  view?: { of: string; state: ViewState }
}

const scenes = new Map<string, SceneEntry>()

export function registerScene(entry: SceneEntry): void {
  if (scenes.has(entry.id)) throw new Error(`scene "${entry.id}" already registered`)
  scenes.set(entry.id, entry)
}

export function unregisterScene(id: string): void {
  scenes.delete(id)
}

export function getScene(id: string): SceneEntry | undefined {
  return scenes.get(id)
}

export function listScenes(): SceneEntry[] {
  return [...scenes.values()]
}

// Screens (owner 2026-12-05: "reconcile the views between the screens … we want the station to be in that screen"):
// every player screen is the station, outside or in. The game opens on the station in orbit (no ship to fly).
// Q105 (owner: "Yes, option A"): "Station in orbit" and "Station" are the two views of one station scene; Tab switches.
const orbit = createOrbitView
registerScene({ id: 'station-orbit', title: 'Station in orbit', view: { of: 'station', state: 'orbit' }, factory: () => new StationModule({ view: 'orbit', orbit }) })
registerScene({ id: 'new-game', title: 'New game: the Opening, in the lab', factory: () => new StationModule({ autoStart: true, mode: newGameMode(), orbit }) })
registerScene({ id: 'zoo-day', title: 'Zoo episode: the morning inside the walls', factory: () => new StationModule({ autoStart: true, startAt: 'Zoo', orbit }) })
registerScene({ id: 'station', title: 'Station: station-a sector 1', view: { of: 'station', state: 'inside' }, factory: () => new StationModule({ orbit }) })
// Mobile M0 watch mode (`src/watch/`): one Concert beat, the house seated and dimmed; not listed in the menu.
registerScene({ id: 'watch-concert', title: 'Watch: the Concert', group: 'watch', factory: () => new StationModule({ autoStart: true, startAt: 'Concert', orbit }) })
// Dev benches (the menu lists them in dev builds only): the legacy ship flight and the planet walk are not the game's
// subject; the mock and the pulse are the scene-switch leak test's two 2D scenes.
registerScene({ id: 'playbox', title: 'Playbox: legacy ship flight', group: 'dev', factory: () => new PlayboxModule() })
registerScene({ id: 'surface', title: 'Surface: planet-a walk (S3c)', group: 'dev', factory: () => new SurfaceModule() })
registerScene({ id: 'mock', title: 'Mock module (leak test)', group: 'dev', factory: () => new MockModule() })
registerScene({ id: 'pulse', title: 'Pulse (leak test, 2D)', group: 'dev', factory: () => new PulseScene() })
registerScene({ id: 'planet-preview', title: 'Planet preview (S2)', group: 'dev', factory: () => new PlanetPreviewModule() })
registerScene({ id: 'asset-gallery', title: 'Asset gallery: toy-mode station props', group: 'dev', factory: () => new AssetGallery() })
registerScene({ id: 'station-exterior', title: 'Station exterior: core, ring and docks (Q88)', group: 'dev', factory: () => new StationExterior() })
registerScene({ id: 'forge-yard', title: 'Forge yard: the Tern draft through mountAsset (L66)', group: 'dev', factory: () => new ForgeYard() })
registerScene({ id: 'experience-bench', title: 'Experience bench: the hub contract on a toy (H1)', group: 'dev', factory: () => new ExperienceBench() })

let defaultSceneId = 'station-orbit'

/** The scene `/game` opens with. */
export function getDefaultSceneId(): string {
  return defaultSceneId
}

/** Tests without WebGL (happy-dom) switch the default to a 2D scene. */
export function setDefaultSceneId(id: string): void {
  if (!scenes.has(id)) throw new Error(`unknown scene "${id}"`)
  defaultSceneId = id
}
