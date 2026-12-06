/**
 * L1 layer contract (docs/PLAN.md §4 L1).
 *
 * A layer is one discrete scale band of the universe (system → orbit → surface). It owns its own
 * scene graph and camera in its own units; everything that crosses a layer boundary is expressed in
 * METRES so layers never have to know each other's `unitsPerMetre`.
 *
 * Kept minimal on purpose: S3 (surface) and S4 (handover) are the first consumers and extend it.
 */
import type { PerspectiveCamera, Scene } from 'three'

/** Per-layer budget. Higher layers get less. Values are caps, not targets. */
export interface DetailBudget {
  /** Width segments of a sphere primitive (height segments = half). */
  sphereSegments: number
  /** Max instanced objects this layer may draw (asteroids, debris, stars). */
  maxInstances: number
  /** Shadow map edge in px; 0 = no shadows. */
  shadowMapSize: number
}

/** How objects outside `retained` are still drawn from inside this layer. */
export type ImpostorMode = 'none' | 'sprite' | 'lowpoly'

export interface LayerParams {
  /** Stable layer id, e.g. 'system', 'orbit:planet-a', 'surface:planet-a'. */
  readonly id: string
  /** World units per metre inside this layer (system layer: 1e-6 → 1 unit = 1000 km). */
  readonly unitsPerMetre: number
  readonly detailBudget: DetailBudget
  /** Ids of the bodies this layer still simulates. `['*']` = everything it knows about. */
  readonly retained: readonly string[]
  /** How non-retained bodies are drawn. */
  readonly impostors: ImpostorMode
  /**
   * Handover thresholds, in metres from this layer's focus body. The stack hands control TO this
   * layer when the camera comes closer than `enterAt`, and takes it AWAY when it goes farther than
   * `exitAt`. `exitAt >= enterAt` (the gap is hysteresis). The root (system) layer uses Infinity
   * for both: it is always eligible and never exits upward.
   */
  readonly enterAt: number
  readonly exitAt: number
}

/** Plain-data state handed across a layer boundary. All lengths in metres, frame = star-centred. */
export interface LayerState {
  /** Simulation time in seconds since t0; drives every analytic orbit. */
  simTime: number
  camera: {
    /** Metres, in the star-centred inertial frame. */
    position: [number, number, number]
    /** Unit quaternion [x, y, z, w]. */
    quaternion: [number, number, number, number]
  }
  /** Body the camera is near / handing over to, if any. */
  focusId?: string
}

export interface BodyDescription {
  id: string
  kind: 'star' | 'planet' | 'moon' | 'ship' | 'debris'
  radiusM: number
  /** Metres, star-centred frame, at `simTime`. */
  positionM: [number, number, number]
}

/** Plain-data snapshot; JSON-serialisable so it can go through `window` debug handles and logs. */
export interface LayerDescription {
  id: string
  params: LayerParams
  active: boolean
  simTime: number
  bodies: BodyDescription[]
}

export interface Layer {
  readonly params: LayerParams
  /** The layer's own graph, in layer units. Valid from construction until `dispose()`. */
  readonly scene: Scene
  /** The layer's camera, in layer units. Valid from construction until `dispose()`. */
  readonly camera: PerspectiveCamera

  /**
   * Activates the layer. Returns nothing. Sets simTime and the camera from `state` (metres →
   * layer units via `unitsPerMetre`) and places every body at `state.simTime`, so the first frame
   * after `enter` matches the outgoing layer's last frame. Calling `enter` while already active
   * re-seeds from `state` (no duplicate objects).
   */
  enter(state: LayerState): void

  /**
   * Advances the simulation by exactly `dt` seconds (a FIXED step; the host owns the accumulator).
   * Returns nothing. No-op when the layer is not active, or when `dt <= 0`.
   */
  tick(dt: number): void

  /**
   * Deactivates the layer and returns its current state in metres (the input for the next layer's
   * `enter`). The scene and its GPU resources are kept, so the layer can be re-entered without a
   * rebuild. Calling `exit` when not active returns the last known state.
   */
  exit(): LayerState

  /** Returns a JSON-safe snapshot at the current simTime. Pure: never mutates the layer. */
  describe(): LayerDescription

  /** Frees every geometry, material and texture the layer created. The layer is unusable after. */
  dispose(): void
}
