/**
 * Views over the one world (Q105, owner 2026-12-05: "Yes, option A"): the game alternates between the outer view (the
 * station in orbit) and direct character control inside, as two states of ONE mounted play scene. A switch changes
 * camera and control; the station's run (story, crowd, shifts, clock) goes on under both.
 *
 * The types live here, below the compositions: the station scene (`modules/`) switches views, the scenes layer
 * (`scenes/StationOrbit.ts`) makes the orbit view and hands its factory in, and the shell's scene store switches a
 * mounted scene's view instead of remounting it when the menu picks another view of the same composition.
 */
import type { WorldRuntime } from './WorldRuntime'

export type ViewState = 'inside' | 'orbit'

/** One orbit view on screen: its camera controls and its share of the canvas. The world's parts outlive it. */
export interface OrbitView {
  /** Once per rendered frame (the scene's fixed steps have already moved the world's clock). */
  frame(dtFrame: number): void
  dispose(): void
}

/**
 * Makes the orbit view in a container; `focusM` is his feet in interior metres (the orbit centres on his place). With
 * `focusNow` the centre follows what he drives each frame (owner 2026-12-13: "lock tab/outside view to whatever is
 * driven atm": the Tern at her helm, him on foot).
 */
export type OrbitViewFactory = (world: WorldRuntime, container: HTMLElement, focusM?: readonly [number, number, number], focusNow?: () => readonly [number, number, number]) => Promise<OrbitView>

/** A mounted scene that shows several views of one composition. */
export interface ViewSwitchable {
  /** Scenes with the same composition are views of one another: the menu switches between them without a remount. */
  readonly composition: string
  readonly view: ViewState
  setView(view: ViewState): void | Promise<void>
}

export function isViewSwitchable(m: unknown): m is ViewSwitchable {
  const v = m as Partial<ViewSwitchable> | null
  return typeof v?.setView === 'function' && typeof v.composition === 'string' && v.composition !== ''
}
