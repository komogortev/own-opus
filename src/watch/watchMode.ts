/**
 * Watch mode's switch (mobile M0): the landing's Watch button turns it on and opens /game on the station in orbit;
 * GameView then shows `WatchOverlay`, which runs the legs. Leaving (Play, a menu scene pick, leaving /game) turns it off.
 */
import { ref } from 'vue'
import type { WatchControl } from './watchRun'
import { isTouchDevice, lockLandscape } from '@/universe/device'
import { rotatePromptShowing } from '@/ui/rotatePrompt'

export const watching = ref(false)

/**
 * Landscape for the run (owner 2026-12-07, option A): on a touch device, fullscreen + landscape lock where the browser
 * offers it (Android Chrome). Fire and forget: the lock settles after the route change, and where it is refused the
 * game view's "Turn your phone" prompt (`ui/rotatePrompt.ts`) asks instead. A desktop testing with `?watch` is left alone.
 */
export function lockForWatch(touch = isTouchDevice()): void {
  if (touch) void lockLandscape()
}

/**
 * Whether the run holds (no leg clock runs): the menu is open, or the "Turn your phone sideways" prompt covers the
 * screen (owner 2026-12-07: "hold the watch run while the prompt shows"), so a viewer who has not turned the phone yet
 * misses nothing. The scene itself goes on underneath (the tour keeps walking); only the legs wait.
 */
export function runHeld(menuOpen: boolean, promptShowing = rotatePromptShowing()): boolean {
  return menuOpen || promptShowing
}

/**
 * The landing's Watch: the landscape lock first (it must start inside the tap), then the scene (so /game mounts it),
 * then the route.
 */
export function startWatch(select: (id: string) => void, go: () => void, lock: () => void = lockForWatch): void {
  lock()
  watching.value = true
  select('station-orbit')
  go()
}

/** The menu actions and episode of whatever scene is mounted, read the way the shell reads them (GameView, GlobalMenu). */
interface MountedScene {
  actions?(): { id: string; label: string; run(): void }[]
  director?: { current?: { episode?: string } | null }
}

/** `WatchControl` over the scene store: `select` skips a scene already shown, so a leg never remounts its own scene. */
export function storeControl(store: { activeId: string; module: unknown; select(id: string): void }): WatchControl {
  const m = () => store.module as MountedScene | null
  const action = (id: string) => m()?.actions?.().find((a) => a.id === id)
  return {
    select: (id) => void (store.activeId === id && store.module ? undefined : store.select(id)),
    run: (id) => {
      const a = action(id)
      a?.run()
      return !!a
    },
    mounted: () => !!m()?.director,
    episode: () => m()?.director?.current?.episode,
    touring: () => !!action('tour')?.label.startsWith('Stop'),
  }
}
