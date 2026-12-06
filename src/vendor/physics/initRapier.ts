/**
 * Rapier init guard, copied from `@base/physics` `PhysicsWorld.ts` (`initRapier`, SHARED 9e44e74).
 * Promise-cached: safe against concurrent callers.
 */
import RAPIER from '@dimforge/rapier3d-compat'

let rapierInitPromise: Promise<void> | null = null

export function initRapier(): Promise<void> {
  if (!rapierInitPromise) rapierInitPromise = RAPIER.init()
  return rapierInitPromise
}

export { RAPIER }
