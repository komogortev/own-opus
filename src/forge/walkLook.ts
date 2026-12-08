/**
 * Forge walk-mode mouse look (owner L7, 2026-12-06): the game's own `PointerLook` (`control/pointerLook.ts`), not a
 * bench copy. A click captures the pointer and plain movement turns the view; Esc releases it. Only in walk mode: in
 * inspect mode the sink is absent (OrbitControls owns the drag) and a click does not ask for the lock.
 */
import { PointerLook, type LookSink } from '@/control/pointerLook'
import type { BenchMode } from './modes'

export function walkLook(canvas: HTMLCanvasElement, mode: () => BenchMode, sink: () => LookSink | undefined): PointerLook {
  return new PointerLook({ canvas, sink: () => (mode() === 'walk' ? sink() : undefined), dialogOpen: () => mode() !== 'walk' })
}
