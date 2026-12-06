/**
 * The session of play: one `WorldRuntime` from entering /game to leaving it (`views/GameView.vue` opens and closes it).
 * Scenes borrow it: a switch between them keeps the world. A scene mounted outside a session (a unit test that mounts a
 * module directly) gets a private world that its release disposes.
 */
import { WorldRuntime, type WorldBuilders } from './WorldRuntime'

let current: WorldRuntime | null = null
let defaults: WorldBuilders | undefined

/** What sessions opened without builders use (tests without WebGL set stand-ins; undefined = the real ones). */
export function setDefaultWorldBuilders(builders?: WorldBuilders): void {
  defaults = builders
}

/** Opens the session's world (closing one left open). */
export function openWorldSession(builders: WorldBuilders | undefined = defaults): WorldRuntime {
  if (current) closeWorldSession(current)
  current = new WorldRuntime(builders)
  return current
}

/** The open session's world, or null. */
export function currentWorld(): WorldRuntime | null {
  return current
}

/** Closes this world (only clears the session if it is still the current one). */
export function closeWorldSession(world: WorldRuntime): void {
  if (current === world) current = null
  world.dispose()
}

/** The world a mounting scene uses; `release` disposes it only when it was private to that scene. */
export function borrowWorld(): { world: WorldRuntime; release: () => void } {
  if (current && !current.isDisposed) return { world: current, release: () => undefined }
  const world = new WorldRuntime(defaults)
  return { world, release: () => world.dispose() }
}
